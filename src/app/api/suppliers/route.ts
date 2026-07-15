import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { CatalogService, type SupplierRequest } from '@/modules/supply-chain/application/catalog-service'
import { PrismaCatalogRepository } from '@/modules/supply-chain/infrastructure/prisma-catalog-repository'
import { failFromError, getServerAuthContext } from '../_shared/auth'
import { ok } from '../_shared/json'

export const dynamic = 'force-dynamic'

function parseSupplier(value: unknown): SupplierRequest {
  if (!value || typeof value !== 'object') throw new Error('请求体不能为空')
  const body = value as Record<string, unknown>
  if (typeof body.code !== 'string') throw new Error('编号不能为空')
  if (typeof body.name !== 'string') throw new Error('名称不能为空')
  return {
    code: body.code,
    name: body.name,
    capabilities:
      body.capabilities && typeof body.capabilities === 'object'
        ? (body.capabilities as Record<string, unknown>)
        : undefined,
    rating: typeof body.rating === 'string' ? body.rating : typeof body.rating === 'number' ? String(body.rating) : undefined,
  }
}

export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const items = await new PrismaCatalogRepository(prisma).listSuppliers(context.tenantId, 100)
    return ok({ suppliers: items.map((item) => ({ ...item, createdAt: item.createdAt.toISOString() })) })
  } catch (error) {
    return failFromError(error, 'SUPPLIERS_READ_FAILED', '供应商读取失败')
  }
}

export async function POST(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const body = parseSupplier(await request.json().catch(() => undefined))
    const service = new CatalogService(new PrismaCatalogRepository(prisma), new PrismaAuditSink(prisma))
    const result = await service.createSupplier(context, body)
    return ok(result, { status: 201 })
  } catch (error) {
    return failFromError(error, 'SUPPLIER_CREATE_FAILED', '供应商创建失败', 400)
  }
}
