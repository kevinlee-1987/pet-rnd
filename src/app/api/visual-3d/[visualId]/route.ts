import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { SelectVisual3DUseCase } from '@/modules/visual-3d/application/select-visual-3d'
import { PrismaVisual3DRepository } from '@/modules/visual-3d/infrastructure/prisma-visual-3d-repository'
import { failFromError, getServerAuthContext } from '../../_shared/auth'
import { ok } from '../../_shared/json'

export const dynamic = 'force-dynamic'

interface PatchBody {
  select?: unknown
}

export async function PATCH(request: Request, { params }: { params: Promise<{ visualId: string }> }) {
  const { visualId } = await params
  try {
    const context = await getServerAuthContext(request)
    const body = (await request.json().catch(() => ({}))) as PatchBody
    if (body.select !== true) throw new Error('仅支持 { select: true }')

    const useCase = new SelectVisual3DUseCase(
      new PrismaVisual3DRepository(prisma),
      new PrismaAuditSink(prisma),
    )
    await useCase.execute(context, visualId)
    return ok({ visualId, selected: true })
  } catch (error) {
    return failFromError(error, 'VISUAL_3D_SELECT_FAILED', '3D 视觉选中失败', 400)
  }
}
