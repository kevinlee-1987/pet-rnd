import type { PrismaClient } from '@prisma/client'
import type { SourceProductPayload } from '../domain/source-adapter'
import type { SourceProductRepository } from '../domain/source-product-repository'
import { filterImageUrls } from '../domain/image-quality'

/** 浏览器扩展回传的单个产品(宽松结构,服务端归一)。 */
export interface IngestProductInput {
  externalId?: unknown
  url?: unknown
  title?: unknown
  description?: unknown
  price?: unknown
  currency?: unknown
  imageUrls?: unknown
}

export interface IngestRequest {
  brand: { domain?: unknown; name?: unknown }
  products: IngestProductInput[]
}

export interface IngestEnqueuer {
  enqueueAnalysis(tenantId: string, sourceProductId: string, contentHash: string): Promise<void>
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined
}

function normalizeDomain(v: unknown): string {
  const d = str(v)
  if (!d) throw new Error('brand.domain 不能为空')
  return d.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '').toLowerCase()
}

function brandNameFrom(domain: string, name: unknown): string {
  return str(name) ?? domain.replace(/\.[a-z.]+$/, '').replace(/[-.]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function toPayload(raw: IngestProductInput): SourceProductPayload | null {
  const url = str(raw.url)
  const title = str(raw.title)
  if (!url || !title) return null
  const externalId = str(raw.externalId) ?? url
  const imageUrls = Array.isArray(raw.imageUrls) ? filterImageUrls(raw.imageUrls.map((x) => String(x))) : []
  const amount = str(raw.price)
  const currency = str(raw.currency)
  return {
    externalId,
    canonicalUrl: url,
    title: title.slice(0, 300),
    description: str(raw.description)?.slice(0, 1200),
    price: amount ? { amount, currency: currency ?? 'USD' } : undefined,
    imageUrls,
    observedAt: new Date(),
    raw: { imageUrls, source: 'extension' },
  }
}

/**
 * 浏览器扩展抓取入库。真实浏览器会话绕过 bot 封锁,把产品回传服务端:
 * upsert 品牌 → 记录快照 → 入队 AI 解析,复用与发现任务相同的下游管线。
 */
export class IngestProductsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly sourceProducts: SourceProductRepository,
    private readonly enqueuer: IngestEnqueuer,
  ) {}

  async ingest(tenantId: string, request: IngestRequest): Promise<{ brandId: string; recorded: number; skipped: number }> {
    const domain = normalizeDomain(request.brand?.domain)
    const name = brandNameFrom(domain, request.brand?.name)
    if (!Array.isArray(request.products)) throw new Error('products 必须是数组')

    const brand = await this.prisma.brand.upsert({
      where: { tenantId_domain: { tenantId, domain } },
      create: { tenantId, name, domain, enabled: true, policy: { adapterType: 'extension', domain } },
      update: {},
      select: { id: true },
    })

    let recorded = 0
    let skipped = 0
    for (const raw of request.products.slice(0, 500)) {
      const payload = toPayload(raw)
      if (!payload) { skipped += 1; continue }
      const snap = await this.sourceProducts.recordSnapshot(tenantId, brand.id, payload)
      recorded += 1
      try {
        await this.enqueuer.enqueueAnalysis(tenantId, snap.sourceProductId, snap.contentHash)
      } catch {
        /* 尽力而为:解析入队失败不影响入库 */
      }
    }
    return { brandId: brand.id, recorded, skipped }
  }
}
