import { prisma } from '@/infrastructure/prisma/client'
import type { LibraryFilters } from '@/modules/product-library/domain/product-library'
import { PrismaProductLibraryRepository } from '@/modules/product-library/infrastructure/prisma-product-library-repository'
import { failFromError, getServerAuthContext } from '../../_shared/auth'
import { csvResponse, toCsv, type CsvColumn } from '../../_shared/csv'
import type { CardProduct } from '@/app/library/product-card'

export const dynamic = 'force-dynamic'

const EXPORT_CAP = 5000

function readFilters(url: URL): LibraryFilters {
  const get = (k: string) => url.searchParams.get(k)?.trim() || undefined
  return {
    category: get('category'),
    style: get('style'),
    priceTier: get('priceTier'),
    audience: get('audience'),
    material: get('material'),
  }
}

const COLUMNS: ReadonlyArray<CsvColumn<CardProduct>> = [
  { header: '标题', value: (p) => p.title },
  { header: '品牌', value: (p) => p.brandName },
  { header: '品类', value: (p) => p.category ?? '' },
  { header: '风格', value: (p) => p.style ?? '' },
  { header: '价格档', value: (p) => p.priceTier ?? '' },
  { header: '材质', value: (p) => p.material ?? '' },
  { header: '配色', value: (p) => p.colorPalette.join(' ') },
  { header: '已解析', value: (p) => (p.analyzed ? '是' : '否') },
  { header: '图片URL', value: (p) => p.imageUrl ?? '' },
  { header: '产品ID', value: (p) => p.id },
]

/** 导出当前筛选下的产品库为 CSV(上限 5000)。 */
export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const filters = readFilters(new URL(request.url))
    const products = await new PrismaProductLibraryRepository(prisma).query(context.tenantId, filters, EXPORT_CAP)
    const csv = toCsv(products, COLUMNS)
    return csvResponse(`products-${new Date().toISOString().slice(0, 10)}.csv`, csv)
  } catch (error) {
    return failFromError(error, 'PRODUCTS_EXPORT_FAILED', '产品导出失败')
  }
}
