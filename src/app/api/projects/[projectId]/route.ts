import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { isProjectStatus } from '@/modules/product-definition/domain/project-state'
import { ProjectTransitionService } from '@/modules/product-definition/application/project-transition-service'
import { failFromError, getServerAuthContext } from '../../_shared/auth'
import { ok } from '../../_shared/json'

export const dynamic = 'force-dynamic'

interface PatchBody {
  status?: unknown
  reason?: unknown
  testsPassed?: unknown
  ownershipComplete?: unknown
}

export async function PATCH(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  try {
    const context = await getServerAuthContext(request)
    const body = (await request.json().catch(() => ({}))) as PatchBody
    const service = new ProjectTransitionService(prisma, new PrismaAuditSink(prisma))

    // 门禁签核开关(测试通过 / 权属完整)
    if (body.testsPassed !== undefined || body.ownershipComplete !== undefined) {
      await service.setGateFlags(context, projectId, {
        testsPassed: typeof body.testsPassed === 'boolean' ? body.testsPassed : undefined,
        ownershipComplete: typeof body.ownershipComplete === 'boolean' ? body.ownershipComplete : undefined,
      })
      return ok({ projectId })
    }

    if (typeof body.status !== 'string' || !isProjectStatus(body.status)) {
      throw new Error('非法的项目状态')
    }
    const reason = typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim() : undefined
    await service.transition(context, { projectId, toStatus: body.status, reason })
    return ok({ projectId })
  } catch (error) {
    return failFromError(error, 'PROJECT_UPDATE_FAILED', '项目更新失败', 400)
  }
}
