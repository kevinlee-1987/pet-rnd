import { describe, expect, it } from 'vitest'
import type { AuditEvent, AuditSink } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { ForbiddenError } from '@/modules/identity/domain/auth-errors'
import { ProductDefinitionService } from '@/modules/product-definition/application/product-definition-service'
import type {
  CreateDefinitionInput,
  DefinitionVersionView,
  ProductDefinitionRepository,
} from '@/modules/product-definition/domain/product-definition'

const owner: AuthContext = { tenantId: 'tenant_1', userId: 'user_1', role: 'OWNER' }
const viewer: AuthContext = { tenantId: 'tenant_1', userId: 'user_v', role: 'VIEWER' }

class MemoryAuditSink implements AuditSink {
  readonly events: AuditEvent[] = []
  async record(event: AuditEvent): Promise<void> {
    this.events.push(event)
  }
}

class FakeDefinitionRepository implements ProductDefinitionRepository {
  projectOk = true
  creates: Array<{ tenantId: string; input: CreateDefinitionInput }> = []
  freezes: Array<{ tenantId: string; definitionId: string }> = []
  supersededOnFreeze = 1

  async projectExists(): Promise<boolean> {
    return this.projectOk
  }
  async createVersion(
    tenantId: string,
    input: CreateDefinitionInput,
  ): Promise<{ definitionId: string; version: number }> {
    this.creates.push({ tenantId, input })
    return { definitionId: 'def_1', version: this.creates.length }
  }
  async freezeVersion(
    tenantId: string,
    definitionId: string,
  ): Promise<{ definitionId: string; version: number; superseded: number }> {
    this.freezes.push({ tenantId, definitionId })
    return { definitionId, version: 2, superseded: this.supersededOnFreeze }
  }
  async listByProject(): Promise<DefinitionVersionView[]> {
    return []
  }
  async getStatus(): Promise<null> {
    return null
  }
}

describe('product definition service — create', () => {
  it('requires project.write capability', async () => {
    const repo = new FakeDefinitionRepository()
    const service = new ProductDefinitionService(repo, new MemoryAuditSink())
    await expect(
      service.createVersion(viewer, { projectId: 'p1', brief: 'b', specification: 's' }),
    ).rejects.toBeInstanceOf(ForbiddenError)
    expect(repo.creates).toHaveLength(0)
  })

  it('creates a version with tenant scope, trims fields, and audits', async () => {
    const repo = new FakeDefinitionRepository()
    const audit = new MemoryAuditSink()
    const service = new ProductDefinitionService(repo, audit)

    const result = await service.createVersion(owner, {
      projectId: '  p1  ',
      brief: '  轻量出行  ',
      specification: '  尺寸区间 M/L  ',
    })

    expect(result).toEqual({ definitionId: 'def_1', version: 1 })
    expect(repo.creates[0]?.tenantId).toBe(owner.tenantId)
    expect(repo.creates[0]?.input.projectId).toBe('p1')
    expect(repo.creates[0]?.input.content).toEqual({ brief: '轻量出行', specification: '尺寸区间 M/L' })
    expect(audit.events[0]?.action).toBe('product-definition.create-version')
  })

  it('rejects when the project is not found', async () => {
    const repo = new FakeDefinitionRepository()
    repo.projectOk = false
    const service = new ProductDefinitionService(repo, new MemoryAuditSink())
    await expect(
      service.createVersion(owner, { projectId: 'ghost', brief: 'b', specification: 's' }),
    ).rejects.toThrow('项目不存在或不属于当前租户')
  })

  it('rejects empty brief or specification', async () => {
    const repo = new FakeDefinitionRepository()
    const service = new ProductDefinitionService(repo, new MemoryAuditSink())
    await expect(
      service.createVersion(owner, { projectId: 'p1', brief: '  ', specification: 's' }),
    ).rejects.toThrow('开发 Brief 不能为空')
  })
})

describe('product definition service — freeze', () => {
  it('requires project.write capability', async () => {
    const repo = new FakeDefinitionRepository()
    const service = new ProductDefinitionService(repo, new MemoryAuditSink())
    await expect(service.freezeVersion(viewer, 'def_1')).rejects.toBeInstanceOf(ForbiddenError)
    expect(repo.freezes).toHaveLength(0)
  })

  it('freezes and records the superseded count in the audit event', async () => {
    const repo = new FakeDefinitionRepository()
    repo.supersededOnFreeze = 1
    const audit = new MemoryAuditSink()
    const service = new ProductDefinitionService(repo, audit)

    await service.freezeVersion(owner, 'def_2')

    expect(repo.freezes[0]).toEqual({ tenantId: owner.tenantId, definitionId: 'def_2' })
    expect(audit.events[0]?.action).toBe('product-definition.freeze')
    expect(audit.events[0]?.metadata).toMatchObject({ superseded: 1 })
  })
})
