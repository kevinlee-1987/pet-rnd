import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { PrismaJobRecordRepository } from '@/infrastructure/jobs/prisma-job-record-repository'
import { prisma } from '@/infrastructure/prisma/client'
import { createJobQueue } from '@/infrastructure/queue/create-job-queue'
import { EnqueueSourceDiscoveryUseCase } from '@/modules/intelligence/application/enqueue-source-discovery'
import { PrismaBrandSourceRepository } from '@/modules/intelligence/infrastructure/prisma-brand-source-repository'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import { failFromError, getServerAuthContext } from '../../../_shared/auth'
import { ok } from '../../../_shared/json'

export const dynamic = 'force-dynamic'

interface DiscoverRequestBody {
  cursor?: unknown
  idempotencyKey?: unknown
}

function parseBody(value: unknown): { cursor?: string; idempotencyKey?: string } {
  if (!value || typeof value !== 'object') return {}
  const body = value as DiscoverRequestBody
  return {
    cursor: typeof body.cursor === 'string' && body.cursor.trim() ? body.cursor : undefined,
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
    const useCase = new EnqueueSourceDiscoveryUseCase(
      new PrismaBrandSourceRepository(prisma),
      new PrismaJobRecordRepository(prisma),
      queue,
      new PrismaAuditSink(prisma),
    )

    const result = await useCase.execute(context, {
      brandId,
      cursor: body.cursor,
      idempotencyKey: body.idempotencyKey,
    })

    return ok(result, { status: 202 })
  } catch (error) {
    return failFromError(error, 'DISCOVERY_ENQUEUE_FAILED', '发现任务创建失败', 400)
  } finally {
    await queue.close()
  }
}
