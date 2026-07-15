import { describe, expect, it } from 'vitest'
import type { AuditEvent, AuditSink } from '@/infrastructure/audit/audit-event'
import type { JobRecordRepository } from '@/infrastructure/jobs/job-record-repository'
import type { JobQueue } from '@/infrastructure/queue/bullmq-job-queue'
import type { TenantJob } from '@/infrastructure/queue/job-contract'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { EnqueueSourceDiscoveryUseCase } from '@/modules/intelligence/application/enqueue-source-discovery'
import { RecordSourceProductSnapshotUseCase } from '@/modules/intelligence/application/record-source-product-snapshot'
import type { BrandSource, BrandSourceRepository } from '@/modules/intelligence/domain/brand-source'
import type { SourceProductPayload } from '@/modules/intelligence/domain/source-adapter'
import type { RecordedSourceSnapshot, SourceProductRepository } from '@/modules/intelligence/domain/source-product-repository'

const context: AuthContext = {
  tenantId: 'tenant_1',
  userId: 'user_1',
  role: 'OWNER',
}

const enabledBrand: BrandSource = {
  id: 'brand_1',
  tenantId: context.tenantId,
  name: 'Example Brand',
  domain: 'example.test',
  enabled: true,
}

class MemoryAuditSink implements AuditSink {
  readonly events: AuditEvent[] = []

  async record(event: AuditEvent): Promise<void> {
    this.events.push(event)
  }
}

class MemoryBrandSourceRepository implements BrandSourceRepository {
  constructor(private readonly brand: BrandSource | null) {}

  async findById(tenantId: string, brandId: string): Promise<BrandSource | null> {
    if (!this.brand || this.brand.tenantId !== tenantId || this.brand.id !== brandId) return null
    return this.brand
  }
}

describe('source use cases', () => {
  it('enqueues discovery using tenant scoped brand records', async () => {
    const auditSink = new MemoryAuditSink()
    const queuedJobs: Array<{ type: string; job: TenantJob }> = []
    const jobRecords: JobRecordRepository = {
      async upsertQueuedJob(type, job) {
        return { id: 'job-record-1', tenantId: job.tenantId, type, idempotencyKey: job.idempotencyKey }
      },
      async markRunning() {},
      async markDone() {},
      async markFailed() {},
    }
    const queue: JobQueue = {
      async enqueue(type, job) {
        queuedJobs.push({ type, job })
        return 'queue-job-1'
      },
    }

    const useCase = new EnqueueSourceDiscoveryUseCase(
      new MemoryBrandSourceRepository(enabledBrand),
      jobRecords,
      queue,
      auditSink,
    )

    const result = await useCase.execute(context, { brandId: enabledBrand.id })

    expect(result).toEqual({
      jobRecordId: 'job-record-1',
      queueJobId: 'queue-job-1',
      idempotencyKey: 'source-discover:brand_1:initial',
    })
    expect(queuedJobs).toHaveLength(1)
    expect(queuedJobs[0]?.job.tenantId).toBe(context.tenantId)
    expect(queuedJobs[0]?.job.payload).toEqual({ brandId: enabledBrand.id })
    expect(auditSink.events[0]?.action).toBe('source.discovery.enqueue')
  })

  it('rejects discovery for disabled brands before enqueueing', async () => {
    const disabledBrand = { ...enabledBrand, enabled: false }
    const jobRecords: JobRecordRepository = {
      async upsertQueuedJob() {
        throw new Error('should not persist job')
      },
      async markRunning() {},
      async markDone() {},
      async markFailed() {},
    }
    const queue: JobQueue = {
      async enqueue() {
        throw new Error('should not enqueue job')
      },
    }

    const useCase = new EnqueueSourceDiscoveryUseCase(
      new MemoryBrandSourceRepository(disabledBrand),
      jobRecords,
      queue,
      new MemoryAuditSink(),
    )

    await expect(useCase.execute(context, { brandId: disabledBrand.id })).rejects.toThrow('品牌来源已停用')
  })

  it('records source product snapshots with tenant and brand scope', async () => {
    const auditSink = new MemoryAuditSink()
    const product: SourceProductPayload = {
      externalId: 'product-1',
      canonicalUrl: 'https://example.test/products/product-1',
      title: 'Test Product',
      imageUrls: [],
      observedAt: new Date('2026-07-13T00:00:00.000Z'),
      raw: { title: 'Test Product' },
    }
    const recorded: RecordedSourceSnapshot = {
      sourceProductId: 'source-product-1',
      snapshotId: 'snapshot-1',
      contentHash: 'hash-1',
    }
    const sourceProducts: SourceProductRepository = {
      async recordSnapshot(tenantId, brandId, payload) {
        expect(tenantId).toBe(context.tenantId)
        expect(brandId).toBe(enabledBrand.id)
        expect(payload).toBe(product)
        return recorded
      },
    }

    const useCase = new RecordSourceProductSnapshotUseCase(
      new MemoryBrandSourceRepository(enabledBrand),
      sourceProducts,
      auditSink,
    )

    await expect(useCase.execute(context, { brandId: enabledBrand.id, product })).resolves.toEqual(recorded)
    expect(auditSink.events[0]?.action).toBe('source.product.snapshot.record')
    expect(auditSink.events[0]?.tenantId).toBe(context.tenantId)
  })
})
