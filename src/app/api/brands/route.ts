import { prisma } from '@/infrastructure/prisma/client'
import type { Prisma } from '@prisma/client'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import { failFromError, getServerAuthContext } from '../_shared/auth'
import { ok } from '../_shared/json'

export const dynamic = 'force-dynamic'

interface BrandBody {
  name?: unknown
  domain?: unknown
  enabled?: unknown
  policy?: unknown
}

function parseBrandBody(value: unknown): {
  name: string
  domain: string
  enabled: boolean
  policy?: unknown
} {
  if (!value || typeof value !== 'object') throw new Error('请求体不能为空')
  const body = value as BrandBody
  if (typeof body.name !== 'string' || !body.name.trim()) throw new Error('品牌名称不能为空')
  if (typeof body.domain !== 'string' || !body.domain.trim()) throw new Error('品牌域名不能为空')
  return {
    name: body.name.trim(),
    domain: body.domain.trim().toLowerCase(),
    enabled: typeof body.enabled === 'boolean' ? body.enabled : true,
    policy: body.policy,
  }
}

export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const brands = await prisma.brand.findMany({
      where: { tenantId: context.tenantId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        domain: true,
        enabled: true,
        policy: true,
        createdAt: true,
        updatedAt: true,
      },
    })

    return ok({
      tenantId: context.tenantId,
      brands: brands.map((brand) => ({
        ...brand,
        createdAt: brand.createdAt.toISOString(),
        updatedAt: brand.updatedAt.toISOString(),
      })),
    })
  } catch (error) {
    return failFromError(error, 'BRANDS_READ_FAILED', '品牌来源读取失败')
  }
}

export async function POST(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    assertAuthorized(context, 'source.manage')
    const body = parseBrandBody(await request.json())
    const brand = await prisma.brand.create({
      data: {
        tenantId: context.tenantId,
        name: body.name,
        domain: body.domain,
        enabled: body.enabled,
        policy: body.policy === undefined ? undefined : body.policy as Prisma.InputJsonValue,
      },
      select: {
        id: true,
        name: true,
        domain: true,
        enabled: true,
        policy: true,
        createdAt: true,
        updatedAt: true,
      },
    })

    return ok({
      brand: {
        ...brand,
        createdAt: brand.createdAt.toISOString(),
        updatedAt: brand.updatedAt.toISOString(),
      },
    }, { status: 201 })
  } catch (error) {
    return failFromError(error, 'BRAND_CREATE_FAILED', '品牌来源创建失败', 400)
  }
}
