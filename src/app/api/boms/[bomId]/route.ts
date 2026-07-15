import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { BomService } from '@/modules/supply-chain/application/bom-service'
import { PrismaBomRepository } from '@/modules/supply-chain/infrastructure/prisma-bom-repository'
import { failFromError, getServerAuthContext } from '../../_shared/auth'
import { ok } from '../../_shared/json'

export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: { params: Promise<{ bomId: string }> }) {
  const { bomId } = await params
  try {
    const context = await getServerAuthContext(request)
    const detail = await new PrismaBomRepository(prisma).getDetail(context.tenantId, bomId)
    if (!detail) return failFromError(new Error('BOM 版本不存在或不属于当前租户'), 'BOM_NOT_FOUND', 'BOM 版本不存在', 404)
    return ok({ bom: { ...detail, createdAt: detail.createdAt.toISOString() } })
  } catch (error) {
    return failFromError(error, 'BOM_READ_FAILED', 'BOM 读取失败')
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ bomId: string }> }) {
  const { bomId } = await params
  try {
    const context = await getServerAuthContext(request)
    const body = (await request.json().catch(() => ({}))) as { freeze?: unknown }
    if (body.freeze !== true) throw new Error('仅支持 { freeze: true }')
    const service = new BomService(new PrismaBomRepository(prisma), new PrismaAuditSink(prisma))
    await service.freezeVersion(context, bomId)
    return ok({ bomId, status: 'FROZEN' })
  } catch (error) {
    return failFromError(error, 'BOM_FREEZE_FAILED', 'BOM 冻结失败', 400)
  }
}
