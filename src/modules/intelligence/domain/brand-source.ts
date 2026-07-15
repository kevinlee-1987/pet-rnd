export interface BrandSource {
  id: string
  tenantId: string
  name: string
  domain: string
  enabled: boolean
  policy?: unknown
}

export interface BrandSourceRepository {
  findById(tenantId: string, brandId: string): Promise<BrandSource | null>
}
