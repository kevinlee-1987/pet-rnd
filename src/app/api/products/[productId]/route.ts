import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { PrismaJobRecordRepository } from '@/infrastructure/jobs/prisma-job-record-repository'
import { prisma } from '@/infrastructure/prisma/client'
import { createJobQueue } from '@/infrastructure/queue/create-job-queue'
import { EnqueueProductAnalysisUseCase } from '@/modules/product-library/application/enqueue-product-analysis'
import { PrismaProductAnalysisRepository } from '@/modules/product-library/infrastructure/prisma-product-analysis-repository'
import { PrismaProductLibraryRepository } from '@/modules/product-library/infrastructure/prisma-product-library-repository'
import { failFromError, getServerAuthContext } from '../../_shared/auth'
import { ok } from '../../_shared/json'

export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: { params: Promise<{ productId: string }> }) {
  const { productId } = await params
  try {
    const context = await getServerAuthContext(request)
    const detail = await new PrismaProductLibraryRepository(prisma).getDetail(context.tenantId, productId)
    if (!detail) return failFromError(new Error('产品不存在'), 'PRODUCT_NOT_FOUND', '产品不存在', 404)
    return ok({
      product: {
        ...detail,
        observedAt: detail.observedAt?.toISOString() ?? null,
      },
    })
  } catch (error) {
    return failFromError(error, 'PRODUCT_READ_FAILED', '产品读取失败')
  }
}

// 触发/重跑该产品的 AI 视觉解析(异步)。
export async function POST(request: Request, { params }: { params: Promise<{ productId: string }> }) {
  const { productId } = await params
  const queue = createJobQueue()
  try {
    const context = await getServerAuthContext(request)
    const useCase = new EnqueueProductAnalysisUseCase(
      new PrismaProductAnalysisRepository(prisma),
      new PrismaJobRecordRepository(prisma),
      queue,
      new PrismaAuditSink(prisma),
    )
    const result = await useCase.execute(context, productId)
    return ok(result, { status: 202 })
  } catch (error) {
    return failFromError(error, 'PRODUCT_ANALYZE_FAILED', '产品解析入队失败', 400)
  } finally {
    await queue.close()
  }
}
