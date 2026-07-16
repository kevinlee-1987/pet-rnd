import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { OpportunityService } from '@/modules/intelligence/application/opportunity-service'
import { isOpportunityStatus } from '@/modules/intelligence/domain/opportunity-state'
import { PrismaOpportunityRepository } from '@/modules/intelligence/infrastructure/prisma-opportunity-repository'
import { failFromError, getServerAuthContext } from '../../_shared/auth'
import { ok } from '../../_shared/json'

export const dynamic = 'force-dynamic'

interface PatchBody {
  status?: unknown
  score?: unknown
  fastTo?: unknown
}

export async function PATCH(request: Request, { params }: { params: Promise<{ opportunityId: string }> }) {
  const { opportunityId } = await params
  try {
    const context = await getServerAuthContext(request)
    const body = (await request.json().catch(() => ({}))) as PatchBody

    if (body.status === undefined && body.score === undefined && body.fastTo === undefined) {
      throw new Error('请提供 status、fastTo 或 score')
    }

    const service = new OpportunityService(
      new PrismaOpportunityRepository(prisma),
      new PrismaAuditSink(prisma),
    )

    // 一键推进:沿 happy-path 连跳到目标态。
    if (body.fastTo !== undefined) {
      if (typeof body.fastTo !== 'string' || !isOpportunityStatus(body.fastTo)) {
        throw new Error('非法的目标状态')
      }
      await service.advanceTo(context, opportunityId, body.fastTo)
    }

    if (body.status !== undefined) {
      if (typeof body.status !== 'string' || !isOpportunityStatus(body.status)) {
        throw new Error('非法的机会状态')
      }
      await service.changeStatus(context, opportunityId, body.status)
    }

    if (body.score !== undefined) {
      if (typeof body.score !== 'number') throw new Error('评分必须是数字')
      await service.setScore(context, opportunityId, body.score)
    }

    return ok({ opportunityId })
  } catch (error) {
    return failFromError(error, 'OPPORTUNITY_UPDATE_FAILED', '机会更新失败', 400)
  }
}
