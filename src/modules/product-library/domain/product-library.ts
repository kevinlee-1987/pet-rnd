/**
 * 全球产品库读取契约。产品卡片 = 来源产品 + 最新快照标题/图 + AI 解析属性。
 * 支持多维度 faceted 筛选(品类/风格/价格档/人群/材质)。
 */

export interface LibraryFilters {
  category?: string
  style?: string
  priceTier?: string
  audience?: string
  material?: string
}

export interface ProductCard {
  id: string
  snapshotId: string | null
  title: string
  brandName: string
  sourceUrl: string
  imageUrl: string | null
  category: string | null
  style: string | null
  priceTier: string | null
  material: string | null
  colorPalette: string[]
  analyzed: boolean
}

export interface FacetCount {
  value: string
  count: number
}

export interface LibraryFacets {
  category: FacetCount[]
  style: FacetCount[]
  priceTier: FacetCount[]
  audience: FacetCount[]
  material: FacetCount[]
}

export interface ProductDetail {
  id: string
  snapshotId: string | null
  title: string
  description: string | null
  brandName: string
  sourceUrl: string
  imageUrls: string[]
  observedAt: Date | null
  price: string | null
  currency: string | null
  analysis: {
    category: string | null
    style: string | null
    priceTier: string | null
    audience: string | null
    material: string | null
    structure: string | null
    functionDesign: string | null
    sellingPoint: string | null
    colorPalette: string[]
    tags: string[]
    model: string | null
  } | null
}

export interface ProductLibraryRepository {
  query(tenantId: string, filters: LibraryFilters, limit: number, offset?: number): Promise<ProductCard[]>
  /** 各维度计数随已选筛选联动:统计某维度时排除该维度自身的筛选(可继续在本维度内切换)。 */
  facets(tenantId: string, filters: LibraryFilters): Promise<LibraryFacets>
  getDetail(tenantId: string, productId: string): Promise<ProductDetail | null>
  totalCount(tenantId: string, filters: LibraryFilters): Promise<number>
  /** 按属性相似返回与该产品最相似的若干产品(已解析、排除自身)。 */
  findSimilar(tenantId: string, productId: string, limit: number): Promise<ProductCard[]>
}
