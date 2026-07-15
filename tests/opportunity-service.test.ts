import { describe, expect, it } from 'vitest'
import type { AuditEvent, AuditSink } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { ForbiddenError } from '@/modules/identity/domain/auth-errors'
import { OpportunityService } from '@/modules/intelligence/application/opportunity-service'
import type {
  CreateOpportunityInput,
  OpportunityDetail,
  OpportunityRepository,
  OpportunitySummary,
} from '@/modules/intelligence/domain/opportunity'
import type { OpportunityStatus } from '@/modules/intelligence/domain/opportunity-state'
import { InvalidStateTransitionError } from '@/domain/shared/state-machine'

const owner: AuthContext = { tenantId: 'tenant_1', userId: 'user_1', role: 'OWNER' }
const viewer: AuthContext = { tenantId: 'tenant_1', userId: 'user_v', role: 'VIEWER' }

class MemoryAuditSink implements AuditSink {
  readonly events: AuditEvent[] = []
  async record(event: AuditEvent): Promise<void> {
    this.events.push(event)
  }
}

class FakeOpportunityRepository implements OpportunityRepository {
  creates: Array<{ tenantId: string; input: CreateOpportunityInput }> = []
  statusUpdates: Array<{ id: string; toStatus: OpportunityStatus }> = []
  scoreUpdates: Array<{ id: string; score: number }> = []
  status: OpportunityStatus | null = 'DRAFT'

  async createFromInspirations(
    tenantId: string,
    input: CreateOpportunityInput,
  ): Promise<{ opportunityId: string; evidenceCount: number }> {
    this.creates.push({ tenantId, input })
    return { opportunityId: 'opp_1', evidenceCount: input.inspirationIds.length }
  }
  async list(): Promise<OpportunitySummary[]> {
    return []
  }
  async getDetail(): Promise<OpportunityDetail | null> {
    return null
  }
  async getStatus(): Promise<OpportunityStatus | null> {
    return this.status
  }
  async updateStatus(_tenantId: string, opportunityId: string, toStatus: OpportunityStatus): Promise<void> {
    this.statusUpdates.push({ id: opportunityId, toStatus })
  }
  async updateScore(_tenantId: string, opportunityId: string, score: number): Promise<void> {
    this.scoreUpdates.push({ id: opportunityId, score })
  }
}

describe('opportunity service — create', () => {
  it('requires opportunity.write capability', async () => {
    const repo = new FakeOpportunityRepository()
    const service = new OpportunityService(repo, new MemoryAuditSink())
    await expect(
      service.createFromInspirations(viewer, { title: 'T', problem: 'P', inspirationIds: ['i1'] }),
    ).rejects.toBeInstanceOf(ForbiddenError)
    expect(repo.creates).toHaveLength(0)
  })

  it('creates from inspirations with tenant scope, dedupes ids, and audits', async () => {
    const repo = new FakeOpportunityRepository()
    const audit = new MemoryAuditSink()
    const service = new OpportunityService(repo, audit)

    const result = await service.createFromInspirations(owner, {
      title: '  夏季宠物包机会  ',
      problem: '  出行携带痛点  ',
      audience: '  城市养宠青年  ',
      inspirationIds: ['i1', 'i1', ' i2 ', '  '],
    })

    expect(result).toEqual({ opportunityId: 'opp_1', evidenceCount: 2 })
    expect(repo.creates[0]?.tenantId).toBe(owner.tenantId)
    expect(repo.creates[0]?.input.title).toBe('夏季宠物包机会')
    expect(repo.creates[0]?.input.inspirationIds).toEqual(['i1', 'i2'])
    expect(audit.events[0]?.action).toBe('opportunity.create-from-inspirations')
  })

  it('rejects when no inspiration is referenced', async () => {
    const repo = new FakeOpportunityRepository()
    const service = new OpportunityService(repo, new MemoryAuditSink())
    await expect(
      service.createFromInspirations(owner, { title: 'T', problem: 'P', inspirationIds: ['  '] }),
    ).rejects.toThrow('至少需要引用一个灵感')
    expect(repo.creates).toHaveLength(0)
  })

  it('rejects an empty title or problem', async () => {
    const repo = new FakeOpportunityRepository()
    const service = new OpportunityService(repo, new MemoryAuditSink())
    await expect(
      service.createFromInspirations(owner, { title: '   ', problem: 'P', inspirationIds: ['i1'] }),
    ).rejects.toThrow('机会标题不能为空')
  })
})

describe('opportunity service — status machine', () => {
  it('allows a legal transition and audits from/to', async () => {
    const repo = new FakeOpportunityRepository()
    repo.status = 'DRAFT'
    const audit = new MemoryAuditSink()
    const service = new OpportunityService(repo, audit)

    await service.changeStatus(owner, 'opp_1', 'RESEARCHING')

    expect(repo.statusUpdates[0]).toEqual({ id: 'opp_1', toStatus: 'RESEARCHING' })
    expect(audit.events[0]?.metadata).toMatchObject({ fromStatus: 'DRAFT', toStatus: 'RESEARCHING' })
  })

  it('rejects an illegal transition (DRAFT → APPROVED) without writing', async () => {
    const repo = new FakeOpportunityRepository()
    repo.status = 'DRAFT'
    const service = new OpportunityService(repo, new MemoryAuditSink())

    await expect(service.changeStatus(owner, 'opp_1', 'APPROVED')).rejects.toBeInstanceOf(
      InvalidStateTransitionError,
    )
    expect(repo.statusUpdates).toHaveLength(0)
  })

  it('rejects status change on a missing opportunity', async () => {
    const repo = new FakeOpportunityRepository()
    repo.status = null
    const service = new OpportunityService(repo, new MemoryAuditSink())
    await expect(service.changeStatus(owner, 'ghost', 'RESEARCHING')).rejects.toThrow('不属于当前租户')
  })
})

describe('opportunity service — score', () => {
  it('rejects an out-of-range or non-integer score', async () => {
    const repo = new FakeOpportunityRepository()
    const service = new OpportunityService(repo, new MemoryAuditSink())
    await expect(service.setScore(owner, 'opp_1', 120)).rejects.toThrow('评分必须是')
    await expect(service.setScore(owner, 'opp_1', 3.5)).rejects.toThrow('评分必须是')
    expect(repo.scoreUpdates).toHaveLength(0)
  })

  it('saves a valid score and audits', async () => {
    const repo = new FakeOpportunityRepository()
    repo.status = 'RESEARCHING'
    const audit = new MemoryAuditSink()
    const service = new OpportunityService(repo, audit)

    await service.setScore(owner, 'opp_1', 80)

    expect(repo.scoreUpdates[0]).toEqual({ id: 'opp_1', score: 80 })
    expect(audit.events[0]?.action).toBe('opportunity.score')
  })

  it('requires opportunity.write to score', async () => {
    const repo = new FakeOpportunityRepository()
    const service = new OpportunityService(repo, new MemoryAuditSink())
    await expect(service.setScore(viewer, 'opp_1', 50)).rejects.toBeInstanceOf(ForbiddenError)
  })
})
