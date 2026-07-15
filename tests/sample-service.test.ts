import { describe, expect, it } from 'vitest'
import type { AuditEvent, AuditSink } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { ForbiddenError } from '@/modules/identity/domain/auth-errors'
import { InvalidStateTransitionError } from '@/domain/shared/state-machine'
import { SampleService } from '@/modules/sourcing-sampling/application/sample-service'
import type { CreateSampleInput, SampleRepository, SampleReview, SampleView } from '@/modules/sourcing-sampling/domain/sample'
import type { SampleStatus } from '@/modules/sourcing-sampling/domain/sample-state'

const sourcing: AuthContext = { tenantId: 'tenant_1', userId: 'user_s', role: 'SOURCING' }
const designer: AuthContext = { tenantId: 'tenant_1', userId: 'user_d', role: 'DESIGNER' }

class MemoryAuditSink implements AuditSink {
  readonly events: AuditEvent[] = []
  async record(event: AuditEvent): Promise<void> {
    this.events.push(event)
  }
}

class FakeSampleRepository implements SampleRepository {
  created: Array<{ projectId: string; input: CreateSampleInput }> = []
  statusUpdates: Array<{ sampleId: string; toStatus: SampleStatus }> = []
  reviews: Array<{ sampleId: string; review: SampleReview }> = []
  status: SampleStatus | null = 'REQUESTED'
  createShouldThrow: string | null = null

  async createSample(_t: string, projectId: string, input: CreateSampleInput) {
    if (this.createShouldThrow) throw new Error(this.createShouldThrow)
    this.created.push({ projectId, input })
    return { sampleId: 'sample_1', version: 1 }
  }
  async getStatus() {
    return this.status
  }
  async updateStatus(_t: string, sampleId: string, toStatus: SampleStatus) {
    this.statusUpdates.push({ sampleId, toStatus })
  }
  async setReview(_t: string, sampleId: string, review: SampleReview) {
    this.reviews.push({ sampleId, review })
  }
  async listByProject(): Promise<SampleView[]> {
    return []
  }
  async approvedSampleId(): Promise<string | null> {
    return null
  }
}

const validCreate = { supplierId: 's1', definitionVersionId: 'd1', bomVersionId: 'b1' }

describe('sample service — create', () => {
  it('requires sample.write capability', async () => {
    const repo = new FakeSampleRepository()
    const service = new SampleService(repo, new MemoryAuditSink())
    await expect(service.createSample(designer, 'p1', validCreate)).rejects.toBeInstanceOf(ForbiddenError)
    expect(repo.created).toHaveLength(0)
  })

  it('creates a sample (SOURCING) and audits', async () => {
    const repo = new FakeSampleRepository()
    const audit = new MemoryAuditSink()
    const service = new SampleService(repo, audit)
    const result = await service.createSample(sourcing, 'p1', validCreate)
    expect(result).toEqual({ sampleId: 'sample_1', version: 1 })
    expect(repo.created[0]?.input).toEqual(validCreate)
    expect(audit.events[0]?.action).toBe('sample.create')
  })

  it('propagates the frozen-version requirement from the repository', async () => {
    const repo = new FakeSampleRepository()
    repo.createShouldThrow = '打样必须引用已冻结的 BOM 版本'
    const service = new SampleService(repo, new MemoryAuditSink())
    await expect(service.createSample(sourcing, 'p1', validCreate)).rejects.toThrow('打样必须引用已冻结的 BOM 版本')
  })

  it('rejects missing references', async () => {
    const repo = new FakeSampleRepository()
    const service = new SampleService(repo, new MemoryAuditSink())
    await expect(
      service.createSample(sourcing, 'p1', { supplierId: '', definitionVersionId: 'd1', bomVersionId: 'b1' }),
    ).rejects.toThrow('供应商不能为空')
  })
})

describe('sample service — state machine', () => {
  it('allows REQUESTED → IN_PRODUCTION and audits', async () => {
    const repo = new FakeSampleRepository()
    repo.status = 'REQUESTED'
    const audit = new MemoryAuditSink()
    const service = new SampleService(repo, audit)
    await service.changeStatus(sourcing, 'sample_1', 'IN_PRODUCTION')
    expect(repo.statusUpdates[0]).toEqual({ sampleId: 'sample_1', toStatus: 'IN_PRODUCTION' })
    expect(audit.events[0]?.metadata).toMatchObject({ fromStatus: 'REQUESTED', toStatus: 'IN_PRODUCTION' })
  })

  it('rejects an illegal transition (REQUESTED → APPROVED)', async () => {
    const repo = new FakeSampleRepository()
    repo.status = 'REQUESTED'
    const service = new SampleService(repo, new MemoryAuditSink())
    await expect(service.changeStatus(sourcing, 'sample_1', 'APPROVED')).rejects.toBeInstanceOf(
      InvalidStateTransitionError,
    )
    expect(repo.statusUpdates).toHaveLength(0)
  })

  it('allows REVISION_REQUIRED → IN_PRODUCTION rework', async () => {
    const repo = new FakeSampleRepository()
    repo.status = 'REVISION_REQUIRED'
    const service = new SampleService(repo, new MemoryAuditSink())
    await service.changeStatus(sourcing, 'sample_1', 'IN_PRODUCTION')
    expect(repo.statusUpdates[0]?.toStatus).toBe('IN_PRODUCTION')
  })
})

describe('sample service — review', () => {
  it('records a review with parsed issues and audits', async () => {
    const repo = new FakeSampleRepository()
    repo.status = 'UNDER_REVIEW'
    const audit = new MemoryAuditSink()
    const service = new SampleService(repo, audit)
    await service.recordReview(sourcing, 'sample_1', { conclusion: '需整改', issues: ['  拉链卡顿  ', '', '走线不齐'] })
    expect(repo.reviews[0]?.review).toEqual({ conclusion: '需整改', issues: ['拉链卡顿', '走线不齐'] })
    expect(audit.events[0]?.action).toBe('sample.review')
  })

  it('rejects an empty conclusion', async () => {
    const repo = new FakeSampleRepository()
    const service = new SampleService(repo, new MemoryAuditSink())
    await expect(service.recordReview(sourcing, 'sample_1', { conclusion: '  ' })).rejects.toThrow('评审结论不能为空')
  })
})
