import type { Prisma, PrismaClient } from '@prisma/client'
import type {
  FacetCount,
  LibraryFacets,
  LibraryFilters,
  ProductCard,
  ProductDetail,
  ProductLibraryRepository,
} from '../domain/product-library'
import { similarityScore, type ProductAttributes } from '../domain/similarity'

type FacetField = 'category' | 'style' | 'priceTier' | 'audience' | 'material'

/** 从快照 payload 取产品图数组(抓取时把 imageUrls 存进了 payload)。 */
function allImageUrls(payload: unknown): string[] {
  if (payload && typeof payload === 'object' && 'imageUrls' in payload) {
    const imgs = (payload as { imageUrls?: unknown }).imageUrls
    if (Array.isArray(imgs)) return imgs.filter((x): x is string => typeof x === 'string' && x.length > 0)
  }
  return []
}
function firstImageUrl(payload: unknown): string | null {
  return allImageUrls(payload)[0] ?? null
}

/** 构建 ProductAnalysis 筛选;exclude 指定跳过的维度(用于该维度自身的联动计数)。 */
export function analysisFilter(filters: LibraryFilters, exclude?: FacetField): Prisma.ProductAnalysisWhereInput {
  const where: Prisma.ProductAnalysisWhereInput = {}
  if (filters.category && exclude !== 'category') where.category = filters.category
  if (filters.style && exclude !== 'style') where.style = filters.style
  if (filters.priceTier && exclude !== 'priceTier') where.priceTier = filters.priceTier
  if (filters.audience && exclude !== 'audience') where.audience = filters.audience
  if (filters.material && exclude !== 'material') where.material = filters.material
  return where
}

function analysisWhere(filters: LibraryFilters): Prisma.ProductAnalysisWhereInput | undefined {
  const where = analysisFilter(filters)
  return Object.keys(where).length > 0 ? where : undefined
}

export class PrismaProductLibraryRepository implements ProductLibraryRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private buildWhere(tenantId: string, filters: LibraryFilters, hidden: 'visible' | 'hidden' = 'visible'): Prisma.SourceProductWhereInput {
    const analysis = analysisWhere(filters)
    return { tenantId, hidden: hidden === 'hidden', ...(analysis ? { analysis: { is: analysis } } : {}) }
  }

  async query(tenantId: string, filters: LibraryFilters, limit: number, offset = 0, hidden: 'visible' | 'hidden' = 'visible'): Promise<ProductCard[]> {
    const products = await this.prisma.sourceProduct.findMany({
      where: this.buildWhere(tenantId, filters, hidden),
      // 加 id 次级排序保证分页确定性(lastSeenAt 可能相同)。
      orderBy: [{ lastSeenAt: 'desc' }, { id: 'desc' }],
      take: limit,
      skip: offset,
      select: {
        id: true,
        externalId: true,
        canonicalUrl: true,
        brand: { select: { name: true } },
        analysis: {
          select: { category: true, style: true, priceTier: true, material: true, colorPalette: true },
        },
        snapshots: { orderBy: { observedAt: 'desc' }, take: 1, select: { id: true, title: true, payload: true } },
      },
    })

    return products.map((product) => ({
      id: product.id,
      snapshotId: product.snapshots[0]?.id ?? null,
      title: product.snapshots[0]?.title ?? product.externalId,
      brandName: product.brand.name,
      sourceUrl: product.canonicalUrl,
      imageUrl: firstImageUrl(product.snapshots[0]?.payload),
      category: product.analysis?.category ?? null,
      style: product.analysis?.style ?? null,
      priceTier: product.analysis?.priceTier ?? null,
      material: product.analysis?.material ?? null,
      colorPalette: product.analysis?.colorPalette ?? [],
      analyzed: product.analysis !== null,
    }))
  }

  async totalCount(tenantId: string, filters: LibraryFilters, hidden: 'visible' | 'hidden' = 'visible'): Promise<number> {
    return this.prisma.sourceProduct.count({ where: this.buildWhere(tenantId, filters, hidden) })
  }

  /** 隐藏/取消隐藏单个产品(噪音剔除,可逆)。 */
  async setHidden(tenantId: string, productId: string, hidden: boolean): Promise<number> {
    const res = await this.prisma.sourceProduct.updateMany({ where: { id: productId, tenantId }, data: { hidden } })
    return res.count
  }

  /** 按当前筛选批量隐藏/取消隐藏(如把某品类整批隐藏)。
   *  updateMany 不支持关系过滤,故先按关系过滤 findMany 取 id,再按 id 批量更新。 */
  async setHiddenByFilters(tenantId: string, filters: LibraryFilters, hidden: boolean): Promise<number> {
    const analysis = analysisWhere(filters)
    const matching = await this.prisma.sourceProduct.findMany({
      where: { tenantId, hidden: !hidden, ...(analysis ? { analysis: { is: analysis } } : {}) },
      select: { id: true },
    })
    if (matching.length === 0) return 0
    const res = await this.prisma.sourceProduct.updateMany({
      where: { id: { in: matching.map((m) => m.id) }, tenantId },
      data: { hidden },
    })
    return res.count
  }

  async facets(tenantId: string, filters: LibraryFilters, hidden: 'visible' | 'hidden' = 'visible'): Promise<LibraryFacets> {
    const dimension = async (field: FacetField): Promise<FacetCount[]> => {
      const rows = await this.prisma.productAnalysis.groupBy({
        by: [field],
        // 联动:统计本维度时排除本维度自身筛选,应用其它维度的筛选;并排除隐藏产品。
        where: { tenantId, [field]: { not: null }, sourceProduct: { hidden: hidden === 'hidden' }, ...analysisFilter(filters, field) },
        _count: { _all: true },
      })
      return rows
        .map((row) => ({ value: String(row[field]), count: row._count._all }))
        .sort((a, b) => b.count - a.count)
    }

    const [category, style, priceTier, audience, material] = await Promise.all([
      dimension('category'),
      dimension('style'),
      dimension('priceTier'),
      dimension('audience'),
      dimension('material'),
    ])
    return { category, style, priceTier, audience, material }
  }

  async findSimilar(tenantId: string, productId: string, limit: number): Promise<ProductCard[]> {
    const target = await this.prisma.productAnalysis.findFirst({
      where: { sourceProductId: productId, tenantId },
      select: { category: true, style: true, priceTier: true, audience: true, material: true, tags: true, colorPalette: true },
    })
    if (!target) return []

    const candidates = await this.prisma.sourceProduct.findMany({
      where: { tenantId, id: { not: productId }, analysis: { isNot: null } },
      take: 200,
      select: {
        id: true,
        externalId: true,
        canonicalUrl: true,
        brand: { select: { name: true } },
        analysis: {
          select: {
            category: true, style: true, priceTier: true, audience: true, material: true,
            tags: true, colorPalette: true,
          },
        },
        snapshots: { orderBy: { observedAt: 'desc' }, take: 1, select: { id: true, title: true, payload: true } },
      },
    })

    const targetAttr = target as ProductAttributes
    const scored = candidates
      .map((product) => ({
        product,
        score: product.analysis ? similarityScore(targetAttr, product.analysis as ProductAttributes) : 0,
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)

    return scored.map(({ product }) => ({
      id: product.id,
      snapshotId: product.snapshots[0]?.id ?? null,
      title: product.snapshots[0]?.title ?? product.externalId,
      brandName: product.brand.name,
      sourceUrl: product.canonicalUrl,
      imageUrl: firstImageUrl(product.snapshots[0]?.payload),
      category: product.analysis?.category ?? null,
      style: product.analysis?.style ?? null,
      priceTier: product.analysis?.priceTier ?? null,
      material: product.analysis?.material ?? null,
      colorPalette: product.analysis?.colorPalette ?? [],
      analyzed: true,
    }))
  }

  async getDetail(tenantId: string, productId: string): Promise<ProductDetail | null> {
    const product = await this.prisma.sourceProduct.findFirst({
      where: { id: productId, tenantId },
      select: {
        id: true,
        externalId: true,
        canonicalUrl: true,
        brand: { select: { name: true } },
        analysis: true,
        snapshots: {
          orderBy: { observedAt: 'desc' },
          take: 1,
          select: { id: true, title: true, description: true, price: true, currency: true, observedAt: true, payload: true },
        },
      },
    })
    if (!product) return null

    const snapshot = product.snapshots[0]
    const a = product.analysis
    return {
      id: product.id,
      snapshotId: snapshot?.id ?? null,
      title: snapshot?.title ?? product.externalId,
      description: snapshot?.description ?? null,
      brandName: product.brand.name,
      sourceUrl: product.canonicalUrl,
      imageUrls: allImageUrls(snapshot?.payload),
      observedAt: snapshot?.observedAt ?? null,
      price: snapshot?.price?.toString() ?? null,
      currency: snapshot?.currency ?? null,
      analysis: a
        ? {
            category: a.category,
            style: a.style,
            priceTier: a.priceTier,
            audience: a.audience,
            material: a.material,
            structure: a.structure,
            functionDesign: a.functionDesign,
            sellingPoint: a.sellingPoint,
            colorPalette: a.colorPalette,
            tags: a.tags,
            model: a.model,
          }
        : null,
    }
  }
}
