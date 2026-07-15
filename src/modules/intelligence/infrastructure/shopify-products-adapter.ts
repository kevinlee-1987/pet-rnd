import type { BrandSourceAdapter, DiscoveryResult, SourceProductPayload } from '../domain/source-adapter'
import { filterImageUrls } from '../domain/image-quality'

/**
 * Shopify 公开 products.json 适配器。绝大多数 DTC 宠物品牌站跑在 Shopify,
 * `/products.json` 直接返回结构化产品(标题/描述/图/变体价/标签),无需爬 HTML。
 * 品牌 policy:{ adapterType:'shopify-products', domain, currency?, limit?, tag? }。
 */
interface ShopifyPolicy {
  domain: string
  currency: string
  limit: number
  /** 只保留含该标签的产品(可选,粗过滤品类)。 */
  tag?: string
}

interface ShopifyVariant { price?: string; sku?: string }
interface ShopifyImage { src?: string }
interface ShopifyProduct {
  id: number
  handle: string
  title: string
  body_html?: string
  product_type?: string
  vendor?: string
  tags?: string[] | string
  variants?: ShopifyVariant[]
  images?: ShopifyImage[]
  updated_at?: string
}

function policyFromConfig(config: unknown): ShopifyPolicy {
  const v = (config && typeof config === 'object' ? config : {}) as Record<string, unknown>
  const domain = typeof v.domain === 'string' ? v.domain.trim().replace(/^https?:\/\//, '').replace(/\/$/, '') : ''
  if (!domain) throw new Error('shopify-products 适配器缺少 domain')
  const limit = typeof v.limit === 'number' && v.limit > 0 ? Math.min(Math.floor(v.limit), 250) : 50
  return {
    domain,
    currency: typeof v.currency === 'string' && v.currency.trim() ? v.currency.trim() : 'USD',
    limit,
    tag: typeof v.tag === 'string' && v.tag.trim() ? v.tag.trim() : undefined,
  }
}

function stripHtml(html: string | undefined): string | undefined {
  if (!html) return undefined
  const text = html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
  return text ? text.slice(0, 1200) : undefined
}

function tagsOf(product: ShopifyProduct): string[] {
  if (Array.isArray(product.tags)) return product.tags
  if (typeof product.tags === 'string') return product.tags.split(',').map((t) => t.trim()).filter(Boolean)
  return []
}

function toPayload(product: ShopifyProduct, policy: ShopifyPolicy): SourceProductPayload {
  const price = product.variants?.find((v) => v.price)?.price
  const imageUrls = filterImageUrls((product.images ?? []).map((i) => i.src ?? ''))
  return {
    externalId: String(product.id),
    canonicalUrl: `https://${policy.domain}/products/${product.handle}`,
    title: product.title,
    description: stripHtml(product.body_html),
    price: price ? { amount: String(price), currency: policy.currency } : undefined,
    imageUrls,
    observedAt: new Date(),
    // 快照仓储只落 raw,故把图/标签等归一字段也放进 raw,避免真实产品图丢失(可视化库的关键资产)。
    raw: {
      imageUrls,
      productType: product.product_type,
      vendor: product.vendor,
      tags: tagsOf(product),
      updatedAt: product.updated_at,
    },
  }
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'PetRNDShopifyAdapter/0.1' },
    signal: AbortSignal.timeout(20000),
    redirect: 'follow',
  })
  if (!response.ok) throw new Error(`Shopify 请求失败(${response.status}):${url}`)
  return response.json()
}

export class ShopifyProductsAdapter implements BrandSourceAdapter {
  readonly type = 'shopify-products'

  async discoverProducts(config: unknown, cursor?: string): Promise<DiscoveryResult> {
    const policy = policyFromConfig(config)
    const page = cursor ? Number(cursor) : 1
    if (!Number.isInteger(page) || page < 1) throw new Error('非法 shopify cursor')

    const data = (await fetchJson(
      `https://${policy.domain}/products.json?limit=${policy.limit}&page=${page}`,
    )) as { products?: ShopifyProduct[] }
    const all = data.products ?? []
    const filtered = policy.tag
      ? all.filter((p) => tagsOf(p).some((t) => t.toLowerCase().includes(policy.tag!.toLowerCase())))
      : all

    const products = filtered.filter((p) => p.handle && p.title).map((p) => toPayload(p, policy))
    // 满页即可能还有下一页;不足一页说明到底了。
    return { products, nextCursor: all.length >= policy.limit ? String(page + 1) : undefined }
  }

  async fetchProduct(config: unknown, url: string): Promise<SourceProductPayload> {
    const policy = policyFromConfig(config)
    const jsonUrl = url.endsWith('.json') ? url : `${url.replace(/\/$/, '')}.json`
    const data = (await fetchJson(jsonUrl)) as { product?: ShopifyProduct }
    if (!data.product) throw new Error(`Shopify 产品无数据:${url}`)
    return toPayload(data.product, policy)
  }
}
