import assert from 'node:assert/strict'
import { InvalidStateTransitionError } from '../src/domain/shared/state-machine'
import { stableHash } from '../src/domain/shared/stable-hash'
import type { AuditEvent, AuditSink } from '../src/infrastructure/audit/audit-event'
import type { JobRecordRepository } from '../src/infrastructure/jobs/job-record-repository'
import type { JobQueue } from '../src/infrastructure/queue/bullmq-job-queue'
import { assertTenantJob, jobDeduplicationId, type JobType, type TenantJob } from '../src/infrastructure/queue/job-contract'
import { r2Endpoint, readR2Config } from '../src/infrastructure/storage/r2-config'
import { assertTenantStorageKey, tenantStorageKey } from '../src/infrastructure/storage/tenant-key'
import { assertAuthorized, assertTenantScope } from '../src/modules/identity/domain/auth-context'
import { EnqueueSourceDiscoveryUseCase } from '../src/modules/intelligence/application/enqueue-source-discovery'
import { RecordSourceProductSnapshotUseCase } from '../src/modules/intelligence/application/record-source-product-snapshot'
import type { BrandSource, BrandSourceRepository } from '../src/modules/intelligence/domain/brand-source'
import type { BrandSourceAdapter, DiscoveryResult, SourceProductPayload } from '../src/modules/intelligence/domain/source-adapter'
import { SourceAdapterRegistry } from '../src/modules/intelligence/domain/source-adapter-registry'
import type { RecordedSourceSnapshot, SourceProductRepository } from '../src/modules/intelligence/domain/source-product-repository'
import { evaluateProductionGate } from '../src/modules/intellectual-property/domain/production-gate'
import { assertProjectTransition } from '../src/modules/product-definition/domain/project-state'
import { WorkerJobRouter } from '../src/workers/job-router'
import { SourceDiscoverHandler, SourceFetchProductHandler, parseSourceDiscoverPayload, parseSourceFetchProductPayload } from '../src/workers/source/source-handlers'

class MemoryBrandRepository implements BrandSourceRepository {
  constructor(private readonly brands: readonly BrandSource[]) {}

  async findById(tenantId: string, brandId: string): Promise<BrandSource | null> {
    return this.brands.find((brand) => brand.tenantId === tenantId && brand.id === brandId) ?? null
  }
}

class MemoryJobRecordRepository implements JobRecordRepository {
  readonly records: TenantJob[] = []
  readonly statuses: string[] = []

  async upsertQueuedJob(
    type: JobType,
    job: TenantJob,
  ): Promise<{ id: string; tenantId: string; type: string; idempotencyKey: string }> {
    this.records.push(job)
    return {
      id: `record-${this.records.length}`,
      tenantId: job.tenantId,
      type,
      idempotencyKey: job.idempotencyKey,
    }
  }

  async markRunning(): Promise<void> {
    this.statuses.push('RUNNING')
  }

  async markDone(): Promise<void> {
    this.statuses.push('DONE')
  }

  async markFailed(): Promise<void> {
    this.statuses.push('FAILED')
  }
}

class MemoryQueue implements JobQueue {
  readonly jobs: Array<{ type: JobType; job: TenantJob }> = []

  async enqueue(type: JobType, job: TenantJob): Promise<string> {
    this.jobs.push({ type, job })
    return jobDeduplicationId(type, job)
  }
}

class MemoryAuditSink implements AuditSink {
  readonly events: AuditEvent[] = []

  async record(event: AuditEvent): Promise<void> {
    this.events.push(event)
  }
}

class MemorySourceProductRepository implements SourceProductRepository {
  readonly records: Array<{ tenantId: string; brandId: string; payload: SourceProductPayload }> = []

  async recordSnapshot(
    tenantId: string,
    brandId: string,
    payload: SourceProductPayload,
  ): Promise<RecordedSourceSnapshot> {
    this.records.push({ tenantId, brandId, payload })
    const contentHash = stableHash({
      canonicalUrl: payload.canonicalUrl,
      title: payload.title,
      description: payload.description,
      price: payload.price,
      imageUrls: payload.imageUrls,
      raw: payload.raw,
    })
    return {
      sourceProductId: `${tenantId}:${brandId}:${payload.externalId}`,
      snapshotId: `snapshot:${contentHash}`,
      contentHash,
    }
  }
}

class MemorySourceAdapter implements BrandSourceAdapter {
  readonly type = 'memory'

  async discoverProducts(): Promise<DiscoveryResult> {
    return {
      products: [{
        externalId: 'discovered-sku',
        canonicalUrl: 'https://brand-a.example/products/discovered-sku',
        title: 'Discovered Product',
        imageUrls: [],
        observedAt: new Date('2026-07-13T00:00:00.000Z'),
        raw: { discovered: true },
      }],
      nextCursor: 'next-1',
    }
  }

  async fetchProduct(_config: unknown, url: string): Promise<SourceProductPayload> {
    return {
      externalId: 'fetched-sku',
      canonicalUrl: url,
      title: 'Fetched Product',
      imageUrls: [],
      observedAt: new Date('2026-07-13T00:00:00.000Z'),
      raw: { url },
    }
  }
}

assert.doesNotThrow(() => assertProjectTransition('PLANNING', 'DESIGNING'))
assert.throws(() => assertProjectTransition('PLANNING', 'PRODUCTION_READY'), InvalidStateTransitionError)

const blocked = evaluateProductionGate({
  requiredTestsPassed: true,
  ownershipComplete: true,
  openRiskLevels: ['ORANGE'],
})
assert.equal(blocked.allowed, false)
assert.ok(blocked.reasons.includes('存在未关闭的高风险知识产权事项'))

const allowed = evaluateProductionGate({
  approvedConceptVersionId: 'concept-v1',
  frozenDefinitionVersionId: 'definition-v1',
  frozenBomVersionId: 'bom-v1',
  approvedFinalSampleId: 'sample-v3',
  requiredTestsPassed: true,
  ownershipComplete: true,
  ipClearanceId: 'clearance-1',
  openRiskLevels: ['GREEN', 'YELLOW'],
})
assert.equal(allowed.allowed, true)

assert.equal(tenantStorageKey('tenant-a', 'designs/concept.png'), 'tenants/tenant-a/designs/concept.png')
assert.doesNotThrow(() => assertTenantStorageKey('tenant-a', 'tenants/tenant-a/designs/concept.png'))
assert.throws(() => assertTenantStorageKey('tenant-a', 'tenants/tenant-b/designs/concept.png'))
assert.throws(() => tenantStorageKey('tenant-a', '../secret'))

assert.doesNotThrow(() => assertTenantScope({ tenantId: 'tenant-a', userId: 'user-a', role: 'OWNER' }, 'tenant-a'))
assert.throws(() => assertTenantScope({ tenantId: 'tenant-a', userId: 'user-a', role: 'OWNER' }, 'tenant-b'))
assert.doesNotThrow(() => assertAuthorized({ tenantId: 'tenant-a', userId: 'user-a', role: 'IP_REVIEWER' }, 'ip.review'))
assert.throws(() => assertAuthorized({ tenantId: 'tenant-a', userId: 'user-a', role: 'VIEWER' }, 'ip.review'))

assert.doesNotThrow(() => assertTenantJob({ tenantId: 'tenant-a', idempotencyKey: 'job-1', payload: {} }))
assert.throws(() => assertTenantJob({ tenantId: '', idempotencyKey: 'job-1', payload: {} }))
assert.equal(
  jobDeduplicationId('ai.generate-concept', { tenantId: 'tenant-a', idempotencyKey: 'job-1', payload: {} }),
  'tenant-a__ai.generate-concept__job-1',
)

assert.equal(r2Endpoint('account-1'), 'https://account-1.r2.cloudflarestorage.com')
assert.deepEqual(
  readR2Config({
    R2_ACCOUNT_ID: 'account-1',
    R2_ACCESS_KEY_ID: 'access-key',
    R2_SECRET_ACCESS_KEY: 'secret-key',
    R2_BUCKET: 'bucket-1',
  }),
  {
    accountId: 'account-1',
    accessKeyId: 'access-key',
    secretAccessKey: 'secret-key',
    bucket: 'bucket-1',
    publicBaseUrl: undefined,
    endpoint: undefined,
    forcePathStyle: false,
  },
)
assert.throws(() => readR2Config({ R2_ACCOUNT_ID: 'account-1' }))
assert.equal(stableHash({ b: 1, a: 2 }), stableHash({ a: 2, b: 1 }))

const brandRepository = new MemoryBrandRepository([
  { id: 'brand-a', tenantId: 'tenant-a', name: 'Brand A', domain: 'brand-a.example', enabled: true, policy: { adapterType: 'memory' } },
  { id: 'brand-disabled', tenantId: 'tenant-a', name: 'Disabled', domain: 'disabled.example', enabled: false },
  { id: 'brand-b', tenantId: 'tenant-b', name: 'Brand B', domain: 'brand-b.example', enabled: true },
])
const jobRecords = new MemoryJobRecordRepository()
const queue = new MemoryQueue()
const auditSink = new MemoryAuditSink()
const useCase = new EnqueueSourceDiscoveryUseCase(brandRepository, jobRecords, queue, auditSink)

const discovery = await useCase.execute(
  { tenantId: 'tenant-a', userId: 'user-a', role: 'PRODUCT_MANAGER' },
  { brandId: 'brand-a' },
)
assert.equal(discovery.idempotencyKey, 'source-discover:brand-a:initial')
assert.equal(discovery.queueJobId, 'tenant-a__source.discover__source-discover_brand-a_initial')
assert.equal(jobRecords.records.length, 1)
assert.equal(queue.jobs.length, 1)
assert.equal(auditSink.events[0]?.action, 'source.discovery.enqueue')
await assert.rejects(
  () => useCase.execute({ tenantId: 'tenant-a', userId: 'user-a', role: 'VIEWER' }, { brandId: 'brand-a' }),
  /缺少能力/,
)
await assert.rejects(
  () => useCase.execute({ tenantId: 'tenant-a', userId: 'user-a', role: 'PRODUCT_MANAGER' }, { brandId: 'brand-b' }),
  /品牌来源不存在/,
)
await assert.rejects(
  () => useCase.execute({ tenantId: 'tenant-a', userId: 'user-a', role: 'PRODUCT_MANAGER' }, { brandId: 'brand-disabled' }),
  /品牌来源已停用/,
)

const sourceProducts = new MemorySourceProductRepository()
const snapshotUseCase = new RecordSourceProductSnapshotUseCase(brandRepository, sourceProducts, auditSink)
const productPayload: SourceProductPayload = {
  externalId: 'sku-1',
  canonicalUrl: 'https://brand-a.example/products/sku-1',
  title: 'Pet Carrier',
  description: 'Ventilated carrier',
  price: { amount: '39.90', currency: 'USD' },
  imageUrls: ['https://brand-a.example/images/sku-1.png'],
  observedAt: new Date('2026-07-13T00:00:00.000Z'),
  raw: { title: 'Pet Carrier', tags: ['carrier', 'pet'] },
}
const snapshot = await snapshotUseCase.execute(
  { tenantId: 'tenant-a', userId: 'user-a', role: 'PRODUCT_MANAGER' },
  { brandId: 'brand-a', product: productPayload },
)
assert.equal(sourceProducts.records[0]?.tenantId, 'tenant-a')
assert.equal(sourceProducts.records[0]?.brandId, 'brand-a')
assert.match(snapshot.contentHash, /^[a-f0-9]{64}$/)
assert.equal(auditSink.events.at(-1)?.action, 'source.product.snapshot.record')
await assert.rejects(
  () => snapshotUseCase.execute(
    { tenantId: 'tenant-a', userId: 'user-a', role: 'PRODUCT_MANAGER' },
    { brandId: 'brand-b', product: productPayload },
  ),
  /品牌来源不存在/,
)

assert.deepEqual(parseSourceDiscoverPayload({ brandId: 'brand-a', cursor: 'next' }), {
  brandId: 'brand-a',
  cursor: 'next',
})
assert.deepEqual(parseSourceFetchProductPayload({ brandId: 'brand-a', url: 'https://brand-a.example/products/sku-1' }), {
  brandId: 'brand-a',
  url: 'https://brand-a.example/products/sku-1',
})
assert.throws(() => parseSourceDiscoverPayload({ brandId: '' }))

const router = new WorkerJobRouter({
  'source.discover': new SourceDiscoverHandler(),
}, jobRecords)
const routed = await router.handle({
  id: 'job-1',
  name: 'source.discover',
  data: {
    tenantId: 'tenant-a',
    idempotencyKey: 'discover-1',
    payload: { brandId: 'brand-a' },
  },
})
assert.equal(routed.type, 'source.discover')
assert.equal(routed.tenantId, 'tenant-a')
assert.deepEqual(routed.result, { brandId: 'brand-a', accepted: true })
assert.deepEqual(jobRecords.statuses.slice(-2), ['RUNNING', 'DONE'])
await assert.rejects(
  () => router.handle({
    id: 'job-2',
    name: 'asset.export',
    data: {
      tenantId: 'tenant-a',
      idempotencyKey: 'export-1',
      payload: {},
    },
  }),
  /未注册任务处理器/,
)

const registry = new SourceAdapterRegistry()
registry.register(new MemorySourceAdapter())
const realDiscoverHandler = new SourceDiscoverHandler({
  brands: brandRepository,
  sourceProducts,
  adapters: registry,
  auditSink,
})
const discovered = await realDiscoverHandler.handle({
  id: 'job-3',
  name: 'source.discover',
  data: {
    tenantId: 'tenant-a',
    idempotencyKey: 'discover-2',
    payload: { brandId: 'brand-a' },
  },
})
assert.equal(discovered.recordedSnapshots, 1)
assert.equal(discovered.nextCursor, 'next-1')
assert.equal(auditSink.events.at(-1)?.action, 'source.discovery.record')

const fetchHandler = new SourceFetchProductHandler({
  brands: brandRepository,
  sourceProducts,
  adapters: registry,
  auditSink,
})
const fetched = await fetchHandler.handle({
  id: 'job-4',
  name: 'source.fetch-product',
  data: {
    tenantId: 'tenant-a',
    idempotencyKey: 'fetch-1',
    payload: { brandId: 'brand-a', url: 'https://brand-a.example/products/fetched-sku' },
  },
})
assert.equal(fetched.brandId, 'brand-a')
assert.equal(fetched.url, 'https://brand-a.example/products/fetched-sku')
assert.match(fetched.contentHash, /^[a-f0-9]{64}$/)
assert.equal(auditSink.events.at(-1)?.action, 'source.product.fetch.record')

process.stdout.write('领域规则验证通过\n')
