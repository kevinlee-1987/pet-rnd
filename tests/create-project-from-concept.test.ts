import { describe, expect, it } from 'vitest'
import type { AuditEvent, AuditSink } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { ForbiddenError } from '@/modules/identity/domain/auth-errors'
import { CreateProjectFromConceptService } from '@/modules/product-definition/application/create-project-from-concept'
import type { ConceptConversionSource, ProjectConversionStore } from '@/modules/product-definition/domain/project'

const owner: AuthContext = { tenantId: 'tenant_1', userId: 'user_1', role: 'OWNER' }
const viewer: AuthContext = { tenantId: 'tenant_1', userId: 'user_v', role: 'VIEWER' }

class MemoryAuditSink implements AuditSink {
  readonly events: AuditEvent[] = []
  async record(event: AuditEvent): Promise<void> {
    this.events.push(event)
  }
}

class FakeConversionStore implements ProjectConversionStore {
  concept: ConceptConversionSource | null = { status: 'APPROVED', latestVersionId: 'ver_9' }
  convertCalls: Array<{ tenantId: string; input: { conceptId: string; versionId: string; code: string; name: string } }> = []

  async loadConcept(): Promise<ConceptConversionSource | null> {
    return this.concept
  }
  async convert(
    tenantId: string,
    input: { conceptId: string; versionId: string; code: string; name: string },
  ): Promise<{ projectId: string }> {
    this.convertCalls.push({ tenantId, input })
    return { projectId: 'proj_1' }
  }
}

describe('create project from concept', () => {
  it('requires project.write capability', async () => {
    const store = new FakeConversionStore()
    const service = new CreateProjectFromConceptService(store, new MemoryAuditSink())
    await expect(
      service.execute(viewer, { conceptId: 'c1', code: 'P-1', name: 'N' }),
    ).rejects.toBeInstanceOf(ForbiddenError)
    expect(store.convertCalls).toHaveLength(0)
  })

  it('converts an APPROVED concept, freezing its latest version, and audits', async () => {
    const store = new FakeConversionStore()
    store.concept = { status: 'APPROVED', latestVersionId: 'ver_9' }
    const audit = new MemoryAuditSink()
    const service = new CreateProjectFromConceptService(store, audit)

    const result = await service.execute(owner, { conceptId: '  c1  ', code: '  P-1  ', name: '  夏季包  ' })

    expect(result).toEqual({ projectId: 'proj_1' })
    expect(store.convertCalls[0]).toEqual({
      tenantId: owner.tenantId,
      input: { conceptId: 'c1', versionId: 'ver_9', code: 'P-1', name: '夏季包' },
    })
    expect(audit.events[0]?.action).toBe('project.create-from-concept')
    expect(audit.events[0]?.metadata).toMatchObject({ approvedConceptVersionId: 'ver_9' })
  })

  it('rejects when the concept is not found', async () => {
    const store = new FakeConversionStore()
    store.concept = null
    const service = new CreateProjectFromConceptService(store, new MemoryAuditSink())
    await expect(service.execute(owner, { conceptId: 'ghost', code: 'P-1', name: 'N' })).rejects.toThrow(
      '概念不存在或不属于当前租户',
    )
  })

  it('rejects when the concept is not APPROVED', async () => {
    const store = new FakeConversionStore()
    store.concept = { status: 'EVALUATING', latestVersionId: 'ver_9' }
    const service = new CreateProjectFromConceptService(store, new MemoryAuditSink())
    await expect(service.execute(owner, { conceptId: 'c1', code: 'P-1', name: 'N' })).rejects.toThrow(
      '只有已批准的概念才能转为开发项目',
    )
    expect(store.convertCalls).toHaveLength(0)
  })

  it('rejects when the concept has no version', async () => {
    const store = new FakeConversionStore()
    store.concept = { status: 'APPROVED', latestVersionId: null }
    const service = new CreateProjectFromConceptService(store, new MemoryAuditSink())
    await expect(service.execute(owner, { conceptId: 'c1', code: 'P-1', name: 'N' })).rejects.toThrow(
      '概念还没有版本',
    )
  })

  it('rejects a blank code or name', async () => {
    const store = new FakeConversionStore()
    const service = new CreateProjectFromConceptService(store, new MemoryAuditSink())
    await expect(service.execute(owner, { conceptId: 'c1', code: '  ', name: 'N' })).rejects.toThrow(
      '项目编号不能为空',
    )
    expect(store.convertCalls).toHaveLength(0)
  })
})
