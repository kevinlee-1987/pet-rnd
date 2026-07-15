import { describe, expect, it } from 'vitest'
import type { AuditEvent, AuditSink } from '@/infrastructure/audit/audit-event'
import {
  SourceDiscoverHandler,
  SourceFetchProductHandler,
  parseSourceDiscoverPayload,
  type SnapshotAnalysisEnqueuer,
  type SourceHandlerDependencies,
} from '@/workers/source/source-handlers'
import type { BrandSource, BrandSourceRepository } from '@/modules/intelligence/domain/brand-source'
import type { SourceProductRepository } from '@/modules/intelligence/domain/source-product-repository'
import type { SourceAdapterRegistry } from '@/modules/intelligence/domain/source-adapter-registry'
import type { BrandSourceAdapter } from '@/modules/intelligence/domain/source-adapter'

class MemoryAuditSink implements AuditSink {
  readonly events: AuditEvent[] = []
  async record(e: AuditEvent): Promise<void> {
    this.events.push(e)
  }
}

/** 只认 tenant_1 的品牌;其它租户查不到(模拟 Prisma 的 {id,tenantId} 作用域)。 */
class FakeBrandRepo implements BrandSourceRepository {
  constructor(private readonly brand: BrandSource) {}
  async findById(tenantId: string, brandId: string): Promise<BrandSource | null> {
    return tenantId === this.brand.tenantId && brandId === this.brand.id ? this.brand : null
  }
  async listByTenant(): Promise<BrandSource[]> {
    return [this.brand]
  }
  async create(): Promise<BrandSource> {
    return this.brand
  }
  async update(): Promise<BrandSource> {
    return this.brand
  }
}

class FakeSourceProducts implements SourceProductRepository {
  recorded: Array<{ tenantId: string; brandId: string }> = []
  async recordSnapshot(tenantId: string, brandId: string) {
    this.recorded.push({ tenantId, brandId })
    const n = this.recorded.length
    return { sourceProductId: `sp_${n}`, snapshotId: `snap_${n}`, contentHash: `hash_${n}` }
  }
}

function fakeAdapter(products: Array<{ externalId: string; url: string; title: string }>): BrandSourceAdapter {
  return {
    type: 'memory',
    async discoverProducts() {
      return { products, nextCursor: undefined }
    },
    async fetchProduct() {
      return products[0]
    },
  } as unknown as BrandSourceAdapter
}

function fakeRegistry(adapter: BrandSourceAdapter): SourceAdapterRegistry {
  return { get: () => adapter } as unknown as SourceAdapterRegistry
}

const brand: BrandSource = {
  id: 'brand_1',
  tenantId: 'tenant_1',
  name: 'Brand One',
  domain: 'brand-one.example',
  enabled: true,
  policy: { adapterType: 'memory' },
} as BrandSource

function deps(over: Partial<SourceHandlerDependencies> = {}): SourceHandlerDependencies {
  return {
    brands: new FakeBrandRepo(brand),
    sourceProducts: new FakeSourceProducts(),
    adapters: fakeRegistry(fakeAdapter([{ externalId: 'e1', url: 'u1', title: 'T1' }])),
    auditSink: new MemoryAuditSink(),
    ...over,
  }
}

describe('source discover handler', () => {
  it('records snapshots, enqueues analysis, and audits', async () => {
    const sourceProducts = new FakeSourceProducts()
    const enqueued: string[] = []
    const enqueuer: SnapshotAnalysisEnqueuer = {
      async enqueueAnalysis(_t, id) {
        enqueued.push(id)
      },
    }
    const audit = new MemoryAuditSink()
    const handler = new SourceDiscoverHandler(
      deps({
        sourceProducts,
        adapters: fakeRegistry(fakeAdapter([
          { externalId: 'e1', url: 'u1', title: 'T1' },
          { externalId: 'e2', url: 'u2', title: 'T2' },
        ])),
        analysisEnqueuer: enqueuer,
        auditSink: audit,
      }),
    )

    const result = await handler.handle({
      name: 'source.discover',
      data: { tenantId: 'tenant_1', idempotencyKey: 'k', payload: { brandId: 'brand_1' } },
    })

    expect(result.recordedSnapshots).toBe(2)
    expect(sourceProducts.recorded.every((r) => r.tenantId === 'tenant_1')).toBe(true)
    expect(enqueued).toEqual(['sp_1', 'sp_2'])
    expect(audit.events[0]?.action).toBe('source.discovery.record')
  })

  it('拒绝跨租户品牌(worker 侧租户重校验)', async () => {
    const handler = new SourceDiscoverHandler(deps())
    await expect(
      handler.handle({
        name: 'source.discover',
        data: { tenantId: 'tenant_OTHER', idempotencyKey: 'k', payload: { brandId: 'brand_1' } },
      }),
    ).rejects.toThrow('不属于当前租户')
  })

  it('停用品牌拒绝', async () => {
    const handler = new SourceDiscoverHandler(deps({ brands: new FakeBrandRepo({ ...brand, enabled: false }) }))
    await expect(
      handler.handle({ name: 'source.discover', data: { tenantId: 'tenant_1', idempotencyKey: 'k', payload: { brandId: 'brand_1' } } }),
    ).rejects.toThrow('已停用')
  })

  it('解析入队失败不让发现任务失败(best-effort)', async () => {
    const handler = new SourceDiscoverHandler(
      deps({
        analysisEnqueuer: {
          async enqueueAnalysis() {
            throw new Error('redis down')
          },
        },
      }),
    )
    const result = await handler.handle({
      name: 'source.discover',
      data: { tenantId: 'tenant_1', idempotencyKey: 'k', payload: { brandId: 'brand_1' } },
    })
    expect(result.recordedSnapshots).toBe(1)
  })

  it('空 brandId 拒绝', () => {
    expect(() => parseSourceDiscoverPayload({})).toThrow('brandId')
  })
})

describe('source fetch-product handler', () => {
  it('records a snapshot for the fetched url and enqueues analysis', async () => {
    const enqueued: string[] = []
    const handler = new SourceFetchProductHandler(
      deps({ analysisEnqueuer: { async enqueueAnalysis(_t, id) { enqueued.push(id) } } }),
    )
    const result = await handler.handle({
      name: 'source.fetch-product',
      data: { tenantId: 'tenant_1', idempotencyKey: 'k', payload: { brandId: 'brand_1', url: 'https://x/p' } },
    })
    expect(result.sourceProductId).toBe('sp_1')
    expect(enqueued).toEqual(['sp_1'])
  })

  it('拒绝跨租户品牌', async () => {
    const handler = new SourceFetchProductHandler(deps())
    await expect(
      handler.handle({ name: 'source.fetch-product', data: { tenantId: 'tenant_OTHER', idempotencyKey: 'k', payload: { brandId: 'brand_1', url: 'u' } } }),
    ).rejects.toThrow('不属于当前租户')
  })
})
