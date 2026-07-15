import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { BomService, type AddLineRequest } from '@/modules/supply-chain/application/bom-service'
import { PrismaBomRepository } from '@/modules/supply-chain/infrastructure/prisma-bom-repository'
import { failFromError, getServerAuthContext } from '../../../_shared/auth'
import { ok } from '../../../_shared/json'

export const dynamic = 'force-dynamic'

function parseLine(value: unknown): AddLineRequest {
  if (!value || typeof value !== 'object') throw new Error('请求体不能为空')
  const body = value as Record<string, unknown>
  if (typeof body.itemType !== 'string') throw new Error('itemType 不能为空')
  if (typeof body.quantity !== 'string' && typeof body.quantity !== 'number') throw new Error('数量不能为空')
  const asString = (v: unknown) =>
    typeof v === 'string' ? v : typeof v === 'number' ? String(v) : undefined
  return {
    itemType: body.itemType,
    itemId: typeof body.itemId === 'string' ? body.itemId : undefined,
    name: typeof body.name === 'string' ? body.name : undefined,
    quantity: asString(body.quantity) ?? '',
    unit: typeof body.unit === 'string' ? body.unit : '件',
    unitCost: asString(body.unitCost),
    wasteRate: asString(body.wasteRate),
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ bomId: string }> }) {
  const { bomId } = await params
  try {
    const context = await getServerAuthContext(request)
    const body = parseLine(await request.json().catch(() => undefined))
    const service = new BomService(new PrismaBomRepository(prisma), new PrismaAuditSink(prisma))
    const result = await service.addLine(context, bomId, body)
    return ok(result, { status: 201 })
  } catch (error) {
    return failFromError(error, 'BOM_ADD_LINE_FAILED', 'BOM 加行失败', 400)
  }
}
