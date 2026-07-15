import { describe, expect, it } from 'vitest'
import type { AuditEvent, AuditSink } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { ForbiddenError } from '@/modules/identity/domain/auth-errors'
import { InvalidStateTransitionError } from '@/domain/shared/state-machine'
import { ConceptService } from '@/modules/innovation/application/concept-service'
import type {
  ConceptDetail,
  ConceptRepository,
  ConceptSummary,
  ConceptVersionContent,
  CreateConceptInput,
} from '@/modules/innovation/domain/concept'
import type { ConceptStatus } from '@/modules/innovation/domain/concept-state'

const owner: AuthContext = { tenantId: 'tenant_1', userId: 'user_1', role: 'OWNER' }
const viewer: AuthContext = { tenantId: 'tenant_1', userId: 'user_v', role: 'VIEWER' }

class MemoryAuditSink implements AuditSink {
  readonly events: AuditEvent[] = []
  async record(event: AuditEvent): Promise<void> {
    this.events.push(event)
  }
}

class FakeConceptRepository implements ConceptRepository {
  creates: Array<{ tenantId: string; input: CreateConceptInput }> = []
  versions: Array<{ conceptId: string; content: ConceptVersionContent }> = []
  statusUpdates: Array<{ conceptId: string; toStatus: ConceptStatus }> = []
  status: ConceptStatus | null = 'DRAFT'
  createShouldThrow: string | null = null

  async createFromApprovedOpportunity(
    tenantId: string,
    input: CreateConceptInput,
  ): Promise<{ conceptId: string; versionId: string }> {
    if (this.createShouldThrow) throw new Error(this.createShouldThrow)
    this.creates.push({ tenantId, input })
    return { conceptId: 'concept_1', versionId: 'ver_1' }
  }
  async addVersion(
    _tenantId: string,
    conceptId: string,
    content: ConceptVersionContent,
  ): Promise<{ versionId: string; version: number }> {
    this.versions.push({ conceptId, content })
    return { versionId: 'ver_2', version: this.versions.length + 1 }
  }
  async list(): Promise<ConceptSummary[]> {
    return []
  }
  async getDetail(): Promise<ConceptDetail | null> {
    return null
  }
  async getStatus(): Promise<ConceptStatus | null> {
    return this.status
  }
  async updateStatus(_tenantId: string, conceptId: string, toStatus: ConceptStatus): Promise<void> {
    this.statusUpdates.push({ conceptId, toStatus })
  }
}

describe('concept service — create', () => {
  it('requires concept.generate capability', async () => {
    const repo = new FakeConceptRepository()
    const service = new ConceptService(repo, new MemoryAuditSink())
    await expect(
      service.createFromOpportunity(viewer, { opportunityId: 'opp_1', title: 'T', summary: 'S' }),
    ).rejects.toBeInstanceOf(ForbiddenError)
    expect(repo.creates).toHaveLength(0)
  })

  it('creates from an opportunity, trims fields, and audits', async () => {
    const repo = new FakeConceptRepository()
    const audit = new MemoryAuditSink()
    const service = new ConceptService(repo, audit)

    const result = await service.createFromOpportunity(owner, {
      opportunityId: '  opp_1  ',
      title: '  折叠宠物包  ',
      summary: '  轻量化折叠结构  ',
    })

    expect(result).toEqual({ conceptId: 'concept_1', versionId: 'ver_1' })
    expect(repo.creates[0]?.tenantId).toBe(owner.tenantId)
    expect(repo.creates[0]?.input.opportunityId).toBe('opp_1')
    expect(repo.creates[0]?.input.title).toBe('折叠宠物包')
    expect(repo.creates[0]?.input.content).toEqual({ summary: '轻量化折叠结构' })
    expect(audit.events[0]?.action).toBe('concept.create-from-opportunity')
  })

  it('propagates the not-approved rejection from the repository', async () => {
    const repo = new FakeConceptRepository()
    repo.createShouldThrow = '只有已批准的机会才能创建概念'
    const service = new ConceptService(repo, new MemoryAuditSink())
    await expect(
      service.createFromOpportunity(owner, { opportunityId: 'opp_1', title: 'T', summary: 'S' }),
    ).rejects.toThrow('只有已批准的机会才能创建概念')
  })

  it('rejects empty title or summary before hitting the repository', async () => {
    const repo = new FakeConceptRepository()
    const service = new ConceptService(repo, new MemoryAuditSink())
    await expect(
      service.createFromOpportunity(owner, { opportunityId: 'opp_1', title: '  ', summary: 'S' }),
    ).rejects.toThrow('概念标题不能为空')
    expect(repo.creates).toHaveLength(0)
  })
})

describe('concept service — versions', () => {
  it('adds a version and audits', async () => {
    const repo = new FakeConceptRepository()
    const audit = new MemoryAuditSink()
    const service = new ConceptService(repo, audit)

    const result = await service.addVersion(owner, 'concept_1', { summary: '  改进提手  ' })

    expect(result.version).toBeGreaterThan(1)
    expect(repo.versions[0]).toEqual({ conceptId: 'concept_1', content: { summary: '改进提手' } })
    expect(audit.events[0]?.action).toBe('concept.add-version')
  })

  it('rejects a blank version summary', async () => {
    const repo = new FakeConceptRepository()
    const service = new ConceptService(repo, new MemoryAuditSink())
    await expect(service.addVersion(owner, 'concept_1', { summary: '   ' })).rejects.toThrow('版本说明不能为空')
    expect(repo.versions).toHaveLength(0)
  })
})

describe('concept service — review state machine', () => {
  it('allows DRAFT → EVALUATING and audits', async () => {
    const repo = new FakeConceptRepository()
    repo.status = 'DRAFT'
    const audit = new MemoryAuditSink()
    const service = new ConceptService(repo, audit)

    await service.changeStatus(owner, 'concept_1', 'EVALUATING')

    expect(repo.statusUpdates[0]).toEqual({ conceptId: 'concept_1', toStatus: 'EVALUATING' })
    expect(audit.events[0]?.metadata).toMatchObject({ fromStatus: 'DRAFT', toStatus: 'EVALUATING' })
  })

  it('rejects an illegal transition (DRAFT → CONVERTED_TO_PROJECT)', async () => {
    const repo = new FakeConceptRepository()
    repo.status = 'DRAFT'
    const service = new ConceptService(repo, new MemoryAuditSink())
    await expect(service.changeStatus(owner, 'concept_1', 'CONVERTED_TO_PROJECT')).rejects.toBeInstanceOf(
      InvalidStateTransitionError,
    )
    expect(repo.statusUpdates).toHaveLength(0)
  })

  it('rejects status change on a missing concept', async () => {
    const repo = new FakeConceptRepository()
    repo.status = null
    const service = new ConceptService(repo, new MemoryAuditSink())
    await expect(service.changeStatus(owner, 'ghost', 'EVALUATING')).rejects.toThrow('不属于当前租户')
  })
})
