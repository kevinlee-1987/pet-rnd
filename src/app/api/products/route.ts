import { prisma } from '@/infrastructure/prisma/client'
import type { LibraryFilters } from '@/modules/product-library/domain/product-library'
import { PrismaProductLibraryRepository } from '@/modules/product-library/infrastructure/prisma-product-library-repository'
import { failFromError, getServerAuthContext } from '../_shared/auth'
import { ok } from '../_shared/json'

export const dynamic = 'force-dynamic'

function readFilters(url: URL): LibraryFilters {
  const get = (key: string) => {
    const v = url.searchParams.get(key)?.trim()
    return v ? v : undefined
  }
  return {
    category: get('category'),
    style: get('style'),
    priceTier: get('priceTier'),
    audience: get('audience'),
    material: get('material'),
  }
}

function readInt(url: URL, key: string, def: number, max: number): number {
  const n = Number.parseInt(url.searchParams.get(key) ?? '', 10)
  if (!Number.isFinite(n) || n < 0) return def
  return Math.min(n, max)
}

export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const url = new URL(request.url)
    const filters = readFilters(url)
    const limit = readInt(url, 'limit', 60, 120)
    const offset = readInt(url, 'offset', 0, 1_000_000)
    const hidden = url.searchParams.get('hidden') === 'true' ? 'hidden' : 'visible'
    const repo = new PrismaProductLibraryRepository(prisma)
    // offset>0 是「加载更多」翻页,不必重算 facets/total(首屏已给)。
    const [products, facets, total] = await Promise.all([
      repo.query(context.tenantId, filters, limit, offset, hidden),
      offset === 0 ? repo.facets(context.tenantId, filters, hidden) : Promise.resolve(null),
      offset === 0 ? repo.totalCount(context.tenantId, filters, hidden) : Promise.resolve(null),
    ])
    return ok({ tenantId: context.tenantId, total, filters, facets, products, limit, offset, hasMore: products.length === limit })
  } catch (error) {
    return failFromError(error, 'PRODUCTS_READ_FAILED', '产品库读取失败')
  }
}
