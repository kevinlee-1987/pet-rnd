import type { BrandSourceAdapter, DiscoveryResult, SourceProductPayload } from '../domain/source-adapter'
import { filterImageUrls } from '../domain/image-quality'

/**
 * WooCommerce Store API 适配器。WordPress+WooCommerce 站公开 `/wp-json/wc/store/v1/products`,
 * 返回结构化产品(名称/描述/图/价格/永久链接),无需爬 HTML,类同 Shopify products.json。
 * 品牌 policy:{ adapterType:'woocommerce', domain, limit?, currency? }。
 * 注:价格为最小货币单位(需除以 10^currency_minor_unit);部分站有 Cloudflare 挑战会失败。
 */
interface WooPolicy {
  domain: string
  limit: number
}

interface WooPrices {
  price?: string
  currency_code?: string
  currency_minor_unit?: number
}
interface WooImage { src?: string }
interface WooProduct {
  id: number
  name: string
  slug?: string
  permalink?: string
  description?: string
  short_description?: string
  prices?: WooPrices
  images?: WooImage[]
}

function policyFromConfig(config: unknown): WooPolicy {
  const v = (config && typeof config === 'object' ? config : {}) as Record<string, unknown>
  const domain = typeof v.domain === 'string' ? v.domain.trim().replace(/^https?:\/\//, '').replace(/\/$/, '') : ''
  if (!domain) throw new Error('woocommerce 适配器缺少 domain')
  const limit = typeof v.limit === 'number' && v.limit > 0 ? Math.min(Math.floor(v.limit), 100) : 50
  return { domain, limit }
}

const ENTITIES: Record<string, string> = {
  '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#039;': "'", '&#39;': "'", '&apos;': "'", '&nbsp;': ' ',
}
function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&[a-z]+;|&#0?39;/gi, (m) => ENTITIES[m.toLowerCase()] ?? m)
}

function stripHtml(html: string | undefined): string | undefined {
  if (!html) return undefined
  const text = decodeEntities(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
  return text ? text.slice(0, 1200) : undefined
}

function priceOf(prices: WooPrices | undefined): { amount: string; currency: string } | undefined {
  if (!prices?.price) return undefined
  const minor = typeof prices.currency_minor_unit === 'number' ? prices.currency_minor_unit : 2
  const raw = Number(prices.price)
  if (!Number.isFinite(raw)) return undefined
  const amount = minor > 0 ? (raw / 10 ** minor).toFixed(minor) : String(raw)
  return { amount, currency: prices.currency_code || 'USD' }
}

function toPayload(product: WooProduct, domain: string): SourceProductPayload {
  // 个别站 images 可能非数组(异常/空),需守卫,避免整次抓取因一条脏数据中断。
  const imageUrls = filterImageUrls((Array.isArray(product.images) ? product.images : []).map((i) => i?.src ?? ''))
  return {
    externalId: String(product.id),
    canonicalUrl: product.permalink || `https://${domain}/?p=${product.id}`,
    title: decodeEntities(product.name),
    description: stripHtml(product.short_description || product.description),
    price: priceOf(product.prices),
    imageUrls,
    observedAt: new Date(),
    // 快照仓储只落 raw → 把 imageUrls 一并塞入,避免真实产品图丢失。
    raw: { imageUrls, slug: product.slug },
  }
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; PetRNDWooAdapter/0.1)' },
    signal: AbortSignal.timeout(20000),
    redirect: 'follow',
  })
  if (!response.ok) throw new Error(`WooCommerce 请求失败(${response.status}):${url}`)
  return response.json()
}

export class WooCommerceAdapter implements BrandSourceAdapter {
  readonly type = 'woocommerce'

  async discoverProducts(config: unknown, cursor?: string): Promise<DiscoveryResult> {
    const policy = policyFromConfig(config)
    const page = cursor ? Number(cursor) : 1
    if (!Number.isInteger(page) || page < 1) throw new Error('非法 woocommerce cursor')

    const data = (await fetchJson(
      `https://${policy.domain}/wp-json/wc/store/v1/products?per_page=${policy.limit}&page=${page}`,
    )) as WooProduct[]
    const list = Array.isArray(data) ? data : []
    const products = list.filter((p) => p.id && p.name).map((p) => toPayload(p, policy.domain))
    return { products, nextCursor: list.length >= policy.limit ? String(page + 1) : undefined }
  }

  async fetchProduct(config: unknown, url: string): Promise<SourceProductPayload> {
    const policy = policyFromConfig(config)
    // 从永久链接末段取 slug,按 slug 查单品。
    const slug = url.replace(/\/$/, '').split('/').pop() ?? ''
    const data = (await fetchJson(
      `https://${policy.domain}/wp-json/wc/store/v1/products?slug=${encodeURIComponent(slug)}`,
    )) as WooProduct[]
    const product = Array.isArray(data) ? data[0] : undefined
    if (!product) throw new Error(`WooCommerce 产品无数据:${url}`)
    return toPayload(product, policy.domain)
  }
}
