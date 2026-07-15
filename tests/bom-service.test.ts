import { describe, expect, it } from 'vitest'
import type { AuditEvent, AuditSink } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { ForbiddenError } from '@/modules/identity/domain/auth-errors'
import { BomService } from '@/modules/supply-chain/application/bom-service'
import type { AddBomLineInput, BomRepository, BomVersionDetail, BomVersionSummary } from '@/modules/supply-chain/domain/bom'

const sourcing: AuthContext = { tenantId: 'tenant_1', userId: 'user_s', role: 'SOURCING' }
const designer: AuthContext = { tenantId: 'tenant_1', userId: 'user_d', role: 'DESIGNER' }

class MemoryAuditSink implements AuditSink {
  readonly events: AuditEvent[] = []
  async record(event: AuditEvent): Promise<void> {
    this.events.push(event)
  }
}

class FakeBomRepository implements BomRepository {
  projectOk = true
  lines: Array<{ bomId: string; input: AddBomLineInput }> = []
  createdVersion = 1

  async projectExists(): Promise<boolean> {
    return this.projectOk
  }
  async createVersion(): Promise<{ bomId: string; version: number }> {
    return { bomId: 'bom_1', version: this.createdVersion }
  }
  async addLine(_t: string, bomId: string, input: AddBomLineInput): Promise<{ lineId: string; totalCost: string }> {
    this.lines.push({ bomId, input })
    return { lineId: `line_${this.lines.length}`, totalCost: '26.4600' }
  }
  async freezeVersion(): Promise<{ version: number; totalCost: string; superseded: number }> {
    return { version: 2, totalCost: '26.4600', superseded: 1 }
  }
  async listByProject(): Promise<BomVersionSummary[]> {
    return []
  }
  async getDetail(): Promise<BomVersionDetail | null> {
    return null
  }
}

describe('bom service — create version', () => {
  it('requires bom.write capability', async () => {
    const repo = new FakeBomRepository()
    const service = new BomService(repo, new MemoryAuditSink())
    await expect(service.createVersion(designer, 'p1')).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('creates a version and audits (SOURCING allowed)', async () => {
    const repo = new FakeBomRepository()
    const audit = new MemoryAuditSink()
    const service = new BomService(repo, audit)
    const result = await service.createVersion(sourcing, 'p1', 'CNY')
    expect(result).toEqual({ bomId: 'bom_1', version: 1 })
    expect(audit.events[0]?.action).toBe('bom.create-version')
  })

  it('rejects when the project is not found', async () => {
    const repo = new FakeBomRepository()
    repo.projectOk = false
    const service = new BomService(repo, new MemoryAuditSink())
    await expect(service.createVersion(sourcing, 'ghost')).rejects.toThrow('项目不存在或不属于当前租户')
  })
})

describe('bom service — add line', () => {
  it('normalizes numeric fields and passes them to the repository', async () => {
    const repo = new FakeBomRepository()
    const audit = new MemoryAuditSink()
    const service = new BomService(repo, audit)

    const result = await service.addLine(sourcing, 'bom_1', {
      itemType: 'MATERIAL',
      name: '600D 牛津布',
      quantity: '2',
      unit: '米',
      unitCost: '12',
      wasteRate: '0.1',
    })

    expect(result.totalCost).toBe('26.4600')
    expect(repo.lines[0]?.input).toMatchObject({ itemType: 'MATERIAL', quantity: '2', unit: '米', unitCost: '12', wasteRate: '0.1' })
    expect(audit.events[0]?.action).toBe('bom.add-line')
  })

  it('rejects an illegal item type', async () => {
    const repo = new FakeBomRepository()
    const service = new BomService(repo, new MemoryAuditSink())
    await expect(
      service.addLine(sourcing, 'bom_1', { itemType: 'WIDGET', quantity: '1', unit: '件' }),
    ).rejects.toThrow('非法的行类型')
  })

  it('rejects a non-positive quantity', async () => {
    const repo = new FakeBomRepository()
    const service = new BomService(repo, new MemoryAuditSink())
    await expect(
      service.addLine(sourcing, 'bom_1', { itemType: 'MATERIAL', name: 'x', quantity: '0', unit: '件' }),
    ).rejects.toThrow('数量必须是正数')
  })

  it('requires a name for a CUSTOM line', async () => {
    const repo = new FakeBomRepository()
    const service = new BomService(repo, new MemoryAuditSink())
    await expect(
      service.addLine(sourcing, 'bom_1', { itemType: 'CUSTOM', quantity: '1', unit: '件' }),
    ).rejects.toThrow('自由项必须提供名称')
  })
})

describe('bom service — freeze', () => {
  it('freezes and records total cost + superseded count', async () => {
    const repo = new FakeBomRepository()
    const audit = new MemoryAuditSink()
    const service = new BomService(repo, audit)
    await service.freezeVersion(sourcing, 'bom_1')
    expect(audit.events[0]?.action).toBe('bom.freeze')
    expect(audit.events[0]?.metadata).toMatchObject({ totalCost: '26.4600', superseded: 1 })
  })
})
