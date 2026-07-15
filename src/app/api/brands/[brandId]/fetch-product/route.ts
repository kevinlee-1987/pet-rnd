import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { PrismaJobRecordRepository } from '@/infrastructure/jobs/prisma-job-record-repository'
import { prisma } from '@/infrastructure/prisma/client'
import { createJobQueue } from '@/infrastructure/queue/create-job-queue'
import type { TenantJob } from '@/infrastructure/queue/job-contract'
import { PrismaBrandSourceRepository } from '@/modules/intelligence/infrastructure/prisma-brand-source-repository'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import { failFromError, getServerAuthContext } from '../../../_shared/auth'
import { ok } from '../../../_shared/json'

export const dynamic = 'force-dynamic'

interface FetchProductRequestBody {
  url?: unknown
  idempotencyKey?: unknown
}

function parseBody(value: unknown): { url: string; idempotencyKey?: string } {
  if (!value || typeof value !== 'object') throw new Error('请求体不能为空')
  const body = value as FetchProductRequestBody
  if (typeof body.url !== 'string' || !body.url.trim()) throw new Error('产品 URL 不能为空')
  return {
    url: body.url.trim(),
    idempotencyKey: typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()
      ? body.idempotencyKey
      : undefined,
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ brandId: string }> },
) {
  const { brandId } = await params
  const queue = createJobQueue()

  try {
    const context = await getServerAuthContext(request)
    assertAuthorized(context, 'source.manage')
    const body = parseBody(await request.json().catch(() => undefined))
    const brand = await new PrismaBrandSourceRepository(prisma).findById(context.tenantId, brandId)
    if (!brand) throw new Error('品牌来源不存在或不属于当前租户')
    if (!brand.enabled) throw new Error('品牌来源已停用')

    const idempotencyKey = body.idempotencyKey ?? `source-fetch:${brand.id}:${body.url}`
    const job: TenantJob = {
      tenantId: context.tenantId,
      idempotencyKey,
      payload: {
        brandId: brand.id,
        url: body.url,
      },
    }

    const jobRecord = await new PrismaJobRecordRepository(prisma).upsertQueuedJob('source.fetch-product', job)
    const queueJobId = await queue.enqueue('source.fetch-product', job)

    await new PrismaAuditSink(prisma).record({
      tenantId: context.tenantId,
      actorId: context.userId,
      action: 'source.product.fetch.enqueue',
      entityType: 'Brand',
      entityId: brand.id,
      metadata: {
        url: body.url,
        jobRecordId: jobRecord.id,
        queueJobId,
        idempotencyKey,
      },
      occurredAt: new Date(),
    })

    return ok({
      jobRecordId: jobRecord.id,
      queueJobId,
      idempotencyKey,
    }, { status: 202 })
  } catch (error) {
    return failFromError(error, 'FETCH_PRODUCT_ENQUEUE_FAILED', '产品抓取任务创建失败', 400)
  } finally {
    await queue.close()
  }
}
