export interface SourceProductPayload {
  externalId: string
  canonicalUrl: string
  title: string
  description?: string
  price?: { amount: string; currency: string }
  imageUrls: readonly string[]
  observedAt: Date
  raw: unknown
}

export interface DiscoveryResult {
  products: readonly SourceProductPayload[]
  nextCursor?: string
}

export interface BrandSourceAdapter {
  readonly type: string
  discoverProducts(config: unknown, cursor?: string): Promise<DiscoveryResult>
  fetchProduct(config: unknown, url: string): Promise<SourceProductPayload>
}

