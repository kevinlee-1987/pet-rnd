import type { BrandSourceAdapter, DiscoveryResult, SourceProductPayload } from '../domain/source-adapter'
import { filterImageUrls } from '../domain/image-quality'

interface JsonLdProduct {
  '@type'?: string | string[]
  name?: string
  description?: string
  image?: string | string[]
  offers?: {
    price?: string | number
    priceCurrency?: string
  } | Array<{
    price?: string | number
    priceCurrency?: string
  }>
  sku?: string
  productID?: string
}

function stripTags(value: string): string {
  return value.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
}

function decodeBasicEntities(value: string): string {
  return value
    .replaceAll('&amp;', '&')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
}

function firstMatch(html: string, pattern: RegExp): string | undefined {
  const match = html.match(pattern)
  return match?.[1] ? decodeBasicEntities(stripTags(match[1])) : undefined
}

function productTypeMatches(type: JsonLdProduct['@type']): boolean {
  if (Array.isArray(type)) return type.some((item) => item.toLowerCase() === 'product')
  return typeof type === 'string' && type.toLowerCase() === 'product'
}

function findJsonLdProduct(value: unknown): JsonLdProduct | undefined {
  if (!value || typeof value !== 'object') return undefined
  if (Array.isArray(value)) {
    for (const item of value) {
      const product = findJsonLdProduct(item)
      if (product) return product
    }
    return undefined
  }

  const candidate = value as JsonLdProduct & { '@graph'?: unknown }
  if (productTypeMatches(candidate['@type'])) return candidate
  return findJsonLdProduct(candidate['@graph'])
}

function parseJsonLdProduct(html: string): JsonLdProduct | undefined {
  const scripts = html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)
  for (const script of scripts) {
    try {
      const product = findJsonLdProduct(JSON.parse(script[1] ?? ''))
      if (product) return product
    } catch {
      continue
    }
  }
  return undefined
}

function productImages(product: JsonLdProduct | undefined, html: string): string[] {
  if (Array.isArray(product?.image)) return product.image.filter((item) => typeof item === 'string')
  if (typeof product?.image === 'string') return [product.image]
  const ogImage = firstMatch(html, /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["'][^>]*>/i)
  return ogImage ? [ogImage] : []
}

function productPrice(product: JsonLdProduct | undefined): SourceProductPayload['price'] {
  const offer = Array.isArray(product?.offers) ? product.offers[0] : product?.offers
  if (offer?.price === undefined || !offer.priceCurrency) return undefined
  return { amount: String(offer.price), currency: offer.priceCurrency }
}

export class HttpProductPageAdapter implements BrandSourceAdapter {
  readonly type = 'http-product-page'

  async discoverProducts(): Promise<DiscoveryResult> {
    throw new Error('HTTP 产品页适配器不支持自动发现，请使用 source.fetch-product')
  }

  async fetchProduct(_config: unknown, url: string): Promise<SourceProductPayload> {
    const response = await fetch(url, {
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'User-Agent': 'PetRNDSourceAdapter/0.1',
      },
    })
    if (!response.ok) throw new Error(`来源页面请求失败：${response.status}`)

    const html = await response.text()
    const product = parseJsonLdProduct(html)
    const title = product?.name ?? firstMatch(html, /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["'][^>]*>/i)
      ?? firstMatch(html, /<title[^>]*>([\s\S]*?)<\/title>/i)
      ?? url
    const description = product?.description
      ?? firstMatch(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["'][^>]*>/i)
    const externalId = product?.sku ?? product?.productID ?? (new URL(url).pathname || url)
    const imageUrls = filterImageUrls(productImages(product, html))

    return {
      externalId,
      canonicalUrl: url,
      title,
      description,
      price: productPrice(product),
      imageUrls,
      observedAt: new Date(),
      // 快照仓储只落 raw → 一并存 imageUrls,库缩略图才取得到真实产品图。
      raw: {
        adapterType: this.type,
        imageUrls,
        title,
        description,
      },
    }
  }
}
