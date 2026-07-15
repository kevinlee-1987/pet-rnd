import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { SampleService } from '@/modules/sourcing-sampling/application/sample-service'
import { isSampleStatus } from '@/modules/sourcing-sampling/domain/sample-state'
import { PrismaSampleRepository } from '@/modules/sourcing-sampling/infrastructure/prisma-sample-repository'
import { failFromError, getServerAuthContext } from '../../_shared/auth'
import { ok } from '../../_shared/json'

export const dynamic = 'force-dynamic'

interface PatchBody {
  status?: unknown
  conclusion?: unknown
  issues?: unknown
}

export async function PATCH(request: Request, { params }: { params: Promise<{ sampleId: string }> }) {
  const { sampleId } = await params
  try {
    const context = await getServerAuthContext(request)
    const body = (await request.json().catch(() => ({}))) as PatchBody

    if (body.status === undefined && body.conclusion === undefined) {
      throw new Error('请提供 status 或 conclusion')
    }

    const service = new SampleService(new PrismaSampleRepository(prisma), new PrismaAuditSink(prisma))

    if (body.conclusion !== undefined) {
      if (typeof body.conclusion !== 'string') throw new Error('评审结论必须是字符串')
      const issues = Array.isArray(body.issues)
        ? body.issues.filter((i): i is string => typeof i === 'string')
        : undefined
      await service.recordReview(context, sampleId, { conclusion: body.conclusion, issues })
    }

    if (body.status !== undefined) {
      if (typeof body.status !== 'string' || !isSampleStatus(body.status)) throw new Error('非法的样品状态')
      await service.changeStatus(context, sampleId, body.status)
    }

    return ok({ sampleId })
  } catch (error) {
    return failFromError(error, 'SAMPLE_UPDATE_FAILED', '样品更新失败', 400)
  }
}
