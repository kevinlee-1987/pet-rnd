import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { ConceptService } from '@/modules/innovation/application/concept-service'
import { isConceptStatus } from '@/modules/innovation/domain/concept-state'
import { PrismaConceptRepository } from '@/modules/innovation/infrastructure/prisma-concept-repository'
import { failFromError, getServerAuthContext } from '../../_shared/auth'
import { ok } from '../../_shared/json'

export const dynamic = 'force-dynamic'

interface PatchBody {
  status?: unknown
  fastTo?: unknown
}

export async function PATCH(request: Request, { params }: { params: Promise<{ conceptId: string }> }) {
  const { conceptId } = await params
  try {
    const context = await getServerAuthContext(request)
    const body = (await request.json().catch(() => ({}))) as PatchBody
    const service = new ConceptService(new PrismaConceptRepository(prisma), new PrismaAuditSink(prisma))

    // 一键推进:沿 happy-path 连跳到目标态(如直接批准)。
    if (body.fastTo !== undefined) {
      if (typeof body.fastTo !== 'string' || !isConceptStatus(body.fastTo)) throw new Error('非法的目标状态')
      await service.advanceTo(context, conceptId, body.fastTo)
      return ok({ conceptId })
    }

    if (typeof body.status !== 'string' || !isConceptStatus(body.status)) {
      throw new Error('非法的概念状态')
    }
    await service.changeStatus(context, conceptId, body.status)
    return ok({ conceptId })
  } catch (error) {
    return failFromError(error, 'CONCEPT_UPDATE_FAILED', '概念更新失败', 400)
  }
}
