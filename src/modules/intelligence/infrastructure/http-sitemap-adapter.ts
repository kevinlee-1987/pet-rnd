import type { BrandSourceAdapter, DiscoveryResult, SourceProductPayload } from '../domain/source-adapter'
import { HttpProductPageAdapter } from './http-product-page-adapter'

interface SitemapPolicy {
  sitemapUrl?: string
  productUrlIncludes?: string
  limit?: number
}

function policyFromConfig(config: unknown): SitemapPolicy {
  if (!config || typeof config !== 'object') return {}
  const value = config as Record<string, unknown>
  return {
    sitemapUrl: typeof value.sitemapUrl === 'string' ? value.sitemapUrl : undefined,
    productUrlIncludes: typeof value.productUrlIncludes === 'string' ? value.productUrlIncludes : undefined,
    limit: typeof value.limit === 'number' && Number.isInteger(value.limit) ? value.limit : undefined,
  }
}

function extractSitemapUrls(xml: string): string[] {
  return [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)]
    .map((match) => match[1]?.trim())
    .filter((url): url is string => Boolean(url))
}

export class HttpSitemapAdapter implements BrandSourceAdapter {
  readonly type = 'http-sitemap'

  constructor(private readonly productPageAdapter = new HttpProductPageAdapter()) {}

  async discoverProducts(config: unknown, cursor?: string): Promise<DiscoveryResult> {
    const policy = policyFromConfig(config)
    if (!policy.sitemapUrl) throw new Error('http-sitemap 适配器缺少 sitemapUrl')

    const response = await fetch(policy.sitemapUrl, {
      headers: {
        Accept: 'application/xml,text/xml',
        'User-Agent': 'PetRNDSitemapAdapter/0.1',
      },
    })
    if (!response.ok) throw new Error(`Sitemap 请求失败：${response.status}`)

    const urls = extractSitemapUrls(await response.text())
      .filter((url) => !policy.productUrlIncludes || url.includes(policy.productUrlIncludes))

    const startIndex = cursor ? Number(cursor) : 0
    if (!Number.isInteger(startIndex) || startIndex < 0) throw new Error('非法 sitemap cursor')

    const limit = policy.limit ?? 20
    const selected = urls.slice(startIndex, startIndex + limit)
    const products: SourceProductPayload[] = []

    for (const url of selected) {
      products.push(await this.fetchProduct(config, url))
    }

    const nextIndex = startIndex + selected.length
    return {
      products,
      nextCursor: nextIndex < urls.length ? String(nextIndex) : undefined,
    }
  }

  async fetchProduct(config: unknown, url: string): Promise<SourceProductPayload> {
    return this.productPageAdapter.fetchProduct(config, url)
  }
}
