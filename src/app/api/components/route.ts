import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { CatalogService, type ItemRequest } from '@/modules/supply-chain/application/catalog-service'
import { PrismaCatalogRepository } from '@/modules/supply-chain/infrastructure/prisma-catalog-repository'
import { failFromError, getServerAuthContext } from '../_shared/auth'
import { ok } from '../_shared/json'

export const dynamic = 'force-dynamic'

function parseItem(value: unknown): ItemRequest {
  if (!value || typeof value !== 'object') throw new Error('请求体不能为空')
  const body = value as Record<string, unknown>
  if (typeof body.code !== 'string') throw new Error('编号不能为空')
  if (typeof body.name !== 'string') throw new Error('名称不能为空')
  if (typeof body.category !== 'string') throw new Error('类别不能为空')
  return {
    code: body.code,
    name: body.name,
    category: body.category,
    spec: body.spec && typeof body.spec === 'object' ? (body.spec as Record<string, unknown>) : undefined,
    unitCost: typeof body.unitCost === 'string' ? body.unitCost : typeof body.unitCost === 'number' ? String(body.unitCost) : undefined,
    currency: typeof body.currency === 'string' ? body.currency : undefined,
  }
}

export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const items = await new PrismaCatalogRepository(prisma).listComponents(context.tenantId, 100)
    return ok({ components: items.map((item) => ({ ...item, createdAt: item.createdAt.toISOString() })) })
  } catch (error) {
    return failFromError(error, 'COMPONENTS_READ_FAILED', '配件读取失败')
  }
}

export async function POST(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const body = parseItem(await request.json().catch(() => undefined))
    const service = new CatalogService(new PrismaCatalogRepository(prisma), new PrismaAuditSink(prisma))
    const result = await service.createComponent(context, body)
    return ok(result, { status: 201 })
  } catch (error) {
    return failFromError(error, 'COMPONENT_CREATE_FAILED', '配件创建失败', 400)
  }
}
