import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { ProductDefinitionService } from '@/modules/product-definition/application/product-definition-service'
import { PrismaProductDefinitionRepository } from '@/modules/product-definition/infrastructure/prisma-product-definition-repository'
import { failFromError, getServerAuthContext } from '../../../../_shared/auth'
import { ok } from '../../../../_shared/json'

export const dynamic = 'force-dynamic'

interface PatchBody {
  freeze?: unknown
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ projectId: string; definitionId: string }> },
) {
  const { definitionId } = await params
  try {
    const context = await getServerAuthContext(request)
    const body = (await request.json().catch(() => ({}))) as PatchBody
    if (body.freeze !== true) throw new Error('仅支持 { freeze: true }')

    const service = new ProductDefinitionService(
      new PrismaProductDefinitionRepository(prisma),
      new PrismaAuditSink(prisma),
    )
    await service.freezeVersion(context, definitionId)
    return ok({ definitionId, status: 'FROZEN' })
  } catch (error) {
    return failFromError(error, 'DEFINITION_FREEZE_FAILED', '产品定义冻结失败', 400)
  }
}
