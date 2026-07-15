import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { BomService } from '@/modules/supply-chain/application/bom-service'
import { PrismaBomRepository } from '@/modules/supply-chain/infrastructure/prisma-bom-repository'
import { failFromError, getServerAuthContext } from '../../../_shared/auth'
import { ok } from '../../../_shared/json'

export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  try {
    const context = await getServerAuthContext(request)
    const boms = await new PrismaBomRepository(prisma).listByProject(context.tenantId, projectId)
    return ok({
      projectId,
      boms: boms.map((bom) => ({ ...bom, createdAt: bom.createdAt.toISOString() })),
    })
  } catch (error) {
    return failFromError(error, 'BOMS_READ_FAILED', 'BOM 读取失败')
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  try {
    const context = await getServerAuthContext(request)
    const body = (await request.json().catch(() => ({}))) as { currency?: unknown }
    const currency = typeof body.currency === 'string' ? body.currency : undefined
    const service = new BomService(new PrismaBomRepository(prisma), new PrismaAuditSink(prisma))
    const result = await service.createVersion(context, projectId, currency)
    return ok(result, { status: 201 })
  } catch (error) {
    return failFromError(error, 'BOM_CREATE_FAILED', 'BOM 创建失败', 400)
  }
}
