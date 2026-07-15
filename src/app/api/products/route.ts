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

export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const url = new URL(request.url)
    const filters = readFilters(url)
    const repo = new PrismaProductLibraryRepository(prisma)
    const [products, facets, total] = await Promise.all([
      repo.query(context.tenantId, filters, 120),
      repo.facets(context.tenantId, filters),
      repo.totalCount(context.tenantId, filters),
    ])
    return ok({ tenantId: context.tenantId, total, filters, facets, products })
  } catch (error) {
    return failFromError(error, 'PRODUCTS_READ_FAILED', '产品库读取失败')
  }
}
