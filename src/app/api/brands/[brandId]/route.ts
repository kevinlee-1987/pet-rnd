import { prisma } from '@/infrastructure/prisma/client'
import type { Prisma } from '@prisma/client'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import { failFromError, getServerAuthContext } from '../../_shared/auth'
import { ok } from '../../_shared/json'

export const dynamic = 'force-dynamic'

interface BrandPatchBody {
  name?: unknown
  domain?: unknown
  enabled?: unknown
  policy?: unknown
}

function parsePatchBody(value: unknown): {
  name?: string
  domain?: string
  enabled?: boolean
  policy?: unknown
} {
  if (!value || typeof value !== 'object') throw new Error('请求体不能为空')
  const body = value as BrandPatchBody
  return {
    name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : undefined,
    domain: typeof body.domain === 'string' && body.domain.trim() ? body.domain.trim().toLowerCase() : undefined,
    enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
    policy: body.policy,
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ brandId: string }> },
) {
  const { brandId } = await params

  try {
    const context = await getServerAuthContext(request)
    assertAuthorized(context, 'source.manage')
    const body = parsePatchBody(await request.json())
    const existing = await prisma.brand.findFirst({
      where: { id: brandId, tenantId: context.tenantId },
      select: { id: true },
    })
    if (!existing) throw new Error('品牌来源不存在或不属于当前租户')

    const brand = await prisma.brand.update({
      where: { id: brandId },
      data: {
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
    })
  } catch (error) {
    return failFromError(error, 'BRAND_UPDATE_FAILED', '品牌来源更新失败', 400)
  }
}
