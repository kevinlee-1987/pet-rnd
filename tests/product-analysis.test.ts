import { describe, expect, it } from 'vitest'
import type { AuditEvent, AuditSink } from '@/infrastructure/audit/audit-event'
import type { JobRecordRepository } from '@/infrastructure/jobs/job-record-repository'
import type { JobQueue } from '@/infrastructure/queue/bullmq-job-queue'
import type { TenantJob } from '@/infrastructure/queue/job-contract'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { ForbiddenError } from '@/modules/identity/domain/auth-errors'
import { EnqueueProductAnalysisUseCase } from '@/modules/product-library/application/enqueue-product-analysis'
import { ProductAnalysisHandler } from '@/workers/product-library/product-analysis-handler'
import { MockVisionProvider } from '@/modules/product-library/infrastructure/mock-vision-provider'
import type { ProductAnalysisRepository, ProductAnalysisResult } from '@/modules/product-library/domain/product-analysis'

const owner: AuthContext = { tenantId: 'tenant_1', userId: 'user_1', role: 'OWNER' }
const viewer: AuthContext = { tenantId: 'tenant_1', userId: 'user_v', role: 'VIEWER' }

class MemoryAuditSink implements AuditSink {
  readonly events: AuditEvent[] = []
  async record(event: AuditEvent): Promise<void> {
    this.events.push(event)
  }
}

class FakeAnalysisRepository implements ProductAnalysisRepository {
  product: { title: string; description?: string } | null = { title: '半封闭太空舱猫窝' }
  saved: Array<{ sourceProductId: string; result: ProductAnalysisResult }> = []

  async loadForAnalysis() {
    return this.product
  }
  async upsertAnalysis(_t: string, sourceProductId: string, result: ProductAnalysisResult) {
    this.saved.push({ sourceProductId, result })
    return { analysisId: 'an_1' }
  }
}

function fakeJobRecords(): JobRecordRepository {
  return {
    async upsertQueuedJob(type, job) {
      return { id: 'jr_1', tenantId: job.tenantId, type, idempotencyKey: job.idempotencyKey }
    },
    async markRunning() {},
    async markDone() {},
    async markFailed() {},
  }
}

describe('mock vision provider', () => {
  it('is deterministic and infers category from the title', async () => {
    const provider = new MockVisionProvider()
    const a = await provider.analyze({ tenantId: 't', sourceProductId: 'p', title: '半封闭太空舱猫窝' })
    const b = await provider.analyze({ tenantId: 't', sourceProductId: 'p', title: '半封闭太空舱猫窝' })
    expect(a).toEqual(b) // deterministic
    expect(a.category).toBe('宠物窝') // “窝” keyword
    expect(a.colorPalette.length).toBeGreaterThanOrEqual(3)
    expect(a.model).toBe('mock-vision-v1')
  })

  it('produces all nine analysis dimensions', async () => {
    const provider = new MockVisionProvider()
    const a = await provider.analyze({ tenantId: 't', sourceProductId: 'p', title: '智能定时喂食器' })
    expect(a.category).toBe('喂养器具')
    for (const key of ['style', 'priceTier', 'audience', 'material', 'structure', 'functionDesign', 'sellingPoint'] as const) {
      expect(typeof a[key]).toBe('string')
      expect(a[key].length).toBeGreaterThan(0)
    }
  })
})

describe('enqueue product analysis', () => {
  it('requires source.manage capability', async () => {
    const repo = new FakeAnalysisRepository()
    const useCase = new EnqueueProductAnalysisUseCase(repo, fakeJobRecords(), { async enqueue() { return 'q' } }, new MemoryAuditSink())
    await expect(useCase.execute(viewer, 'p1')).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('rejects when the product is not in the tenant', async () => {
    const repo = new FakeAnalysisRepository()
    repo.product = null
    const useCase = new EnqueueProductAnalysisUseCase(repo, fakeJobRecords(), { async enqueue() { return 'q' } }, new MemoryAuditSink())
    await expect(useCase.execute(owner, 'ghost')).rejects.toThrow('来源产品不存在或不属于当前租户')
  })

  it('enqueues ai.analyze-product with tenant scope and idempotency', async () => {
    const repo = new FakeAnalysisRepository()
    const queued: Array<{ type: string; job: TenantJob }> = []
    const queue: JobQueue = { async enqueue(type, job) { queued.push({ type, job }); return 'q1' } }
    const useCase = new EnqueueProductAnalysisUseCase(repo, fakeJobRecords(), queue, new MemoryAuditSink())

    const result = await useCase.execute(owner, 'p1')

    expect(result).toEqual({ jobRecordId: 'jr_1', queueJobId: 'q1' })
    expect(queued[0]?.type).toBe('ai.analyze-product')
    expect(queued[0]?.job.tenantId).toBe(owner.tenantId)
    expect(queued[0]?.job.idempotencyKey).toBe('analyze-product:p1')
  })
})

describe('product analysis worker handler', () => {
  it('analyzes and upserts the result, then audits', async () => {
    const repo = new FakeAnalysisRepository()
    const audit = new MemoryAuditSink()
    const provider = new MockVisionProvider()
    const handler = new ProductAnalysisHandler({ analysis: repo, resolveProvider: async () => provider, auditSink: audit })

    const result = await handler.handle({
      name: 'ai.analyze-product',
      data: { tenantId: owner.tenantId, idempotencyKey: 'analyze-product:p1', payload: { sourceProductId: 'p1' } },
    })

    expect(result).toEqual({ sourceProductId: 'p1', analysisId: 'an_1' })
    expect(repo.saved[0]?.result.category).toBe('宠物窝')
    expect(audit.events[0]?.action).toBe('product.analysis.ready')
  })
})
