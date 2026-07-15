import { NextResponse } from 'next/server'
import { PrismaJobRecordRepository } from '@/infrastructure/jobs/prisma-job-record-repository'
import { prisma } from '@/infrastructure/prisma/client'
import { createJobQueue } from '@/infrastructure/queue/create-job-queue'
import { IngestProductsService, type IngestRequest } from '@/modules/intelligence/application/ingest-products'
import { PrismaSourceProductRepository } from '@/modules/intelligence/infrastructure/prisma-source-product-repository'

export const dynamic = 'force-dynamic'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, x-ingest-token',
  'Access-Control-Max-Age': '86400',
}

function json(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: CORS })
}

/** 校验扩展回传令牌。生产必须配 INGEST_TOKEN;开发未配时放行(与 dev 鉴权一致)。 */
function authOk(request: Request): boolean {
  const expected = process.env.INGEST_TOKEN?.trim()
  const provided = request.headers.get('x-ingest-token')?.trim()
  if (expected) return provided === expected
  return process.env.NODE_ENV !== 'production'
}

function tenantId(): string {
  return process.env.INGEST_TENANT_ID?.trim() || process.env.DEV_TENANT_ID?.trim() || 'tenant_dev_pet_rnd'
}

export function OPTIONS(): NextResponse {
  return new NextResponse(null, { status: 204, headers: CORS })
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!authOk(request)) return json({ ok: false, error: '令牌无效' }, 401)

  const queue = createJobQueue()
  const jobRecords = new PrismaJobRecordRepository(prisma)
  const enqueuer = {
    async enqueueAnalysis(tid: string, sourceProductId: string, contentHash: string): Promise<void> {
      const job = {
        tenantId: tid,
        idempotencyKey: `analyze-product:${sourceProductId}:${contentHash}`,
        payload: { sourceProductId },
      }
      await jobRecords.upsertQueuedJob('ai.analyze-product', job)
      await queue.enqueue('ai.analyze-product', job)
    },
  }

  try {
    const body = (await request.json().catch(() => null)) as IngestRequest | null
    if (!body || typeof body !== 'object') return json({ ok: false, error: '请求体非法' }, 400)

    const service = new IngestProductsService(prisma, new PrismaSourceProductRepository(prisma), enqueuer)
    const result = await service.ingest(tenantId(), body)
    return json({ ok: true, ...result })
  } catch (error) {
    return json({ ok: false, error: error instanceof Error ? error.message : '入库失败' }, 400)
  } finally {
    await queue.close()
  }
}
