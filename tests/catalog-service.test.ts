import { describe, expect, it } from 'vitest'
import type { AuditEvent, AuditSink } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { ForbiddenError } from '@/modules/identity/domain/auth-errors'
import { CatalogService } from '@/modules/supply-chain/application/catalog-service'
import type {
  CatalogItemInput,
  CatalogRepository,
  ProcessInput,
  SupplierInput,
} from '@/modules/supply-chain/domain/catalog'

const owner: AuthContext = { tenantId: 'tenant_1', userId: 'user_1', role: 'OWNER' }
// SOURCING 有 bom.write 与 supplier.write，但没有 concept.generate。
const sourcing: AuthContext = { tenantId: 'tenant_1', userId: 'user_s', role: 'SOURCING' }
// DESIGNER 没有 bom.write / supplier.write。
const designer: AuthContext = { tenantId: 'tenant_1', userId: 'user_d', role: 'DESIGNER' }

class MemoryAuditSink implements AuditSink {
  readonly events: AuditEvent[] = []
  async record(event: AuditEvent): Promise<void> {
    this.events.push(event)
  }
}

class FakeCatalogRepository implements CatalogRepository {
  materials: Array<{ tenantId: string; input: CatalogItemInput }> = []
  suppliers: Array<{ tenantId: string; input: SupplierInput }> = []
  processes: Array<{ tenantId: string; input: ProcessInput }> = []

  async createMaterial(tenantId: string, input: CatalogItemInput) {
    this.materials.push({ tenantId, input })
    return { id: `mat_${this.materials.length}` }
  }
  async listMaterials() {
    return []
  }
  async createComponent() {
    return { id: 'cmp_1' }
  }
  async listComponents() {
    return []
  }
  async createProcess(tenantId: string, input: ProcessInput) {
    this.processes.push({ tenantId, input })
    return { id: 'prc_1' }
  }
  async listProcesses() {
    return []
  }
  async createSupplier(tenantId: string, input: SupplierInput) {
    this.suppliers.push({ tenantId, input })
    return { id: 'sup_1' }
  }
  async listSuppliers() {
    return []
  }
}

describe('catalog service — materials (bom.write)', () => {
  it('lets SOURCING create a material, trims fields, and audits', async () => {
    const repo = new FakeCatalogRepository()
    const audit = new MemoryAuditSink()
    const service = new CatalogService(repo, audit)

    const result = await service.createMaterial(sourcing, {
      code: '  MAT-1  ',
      name: '  600D 牛津布  ',
      category: '  面料  ',
      unitCost: '12.5',
      currency: 'CNY',
    })

    expect(result).toEqual({ id: 'mat_1' })
    expect(repo.materials[0]?.tenantId).toBe('tenant_1')
    expect(repo.materials[0]?.input).toMatchObject({ code: 'MAT-1', name: '600D 牛津布', category: '面料', unitCost: '12.5' })
    expect(audit.events[0]?.action).toBe('material.create')
  })

  it('blocks DESIGNER (no bom.write) from creating a material', async () => {
    const repo = new FakeCatalogRepository()
    const service = new CatalogService(repo, new MemoryAuditSink())
    await expect(
      service.createMaterial(designer, { code: 'M', name: 'N', category: 'C' }),
    ).rejects.toBeInstanceOf(ForbiddenError)
    expect(repo.materials).toHaveLength(0)
  })

  it('rejects a missing code / name / category', async () => {
    const repo = new FakeCatalogRepository()
    const service = new CatalogService(repo, new MemoryAuditSink())
    await expect(service.createMaterial(owner, { code: '  ', name: 'N', category: 'C' })).rejects.toThrow('编号不能为空')
    await expect(service.createMaterial(owner, { code: 'M', name: 'N', category: '  ' })).rejects.toThrow('类别不能为空')
  })

  it('rejects a negative unit cost', async () => {
    const repo = new FakeCatalogRepository()
    const service = new CatalogService(repo, new MemoryAuditSink())
    await expect(
      service.createMaterial(owner, { code: 'M', name: 'N', category: 'C', unitCost: '-3' }),
    ).rejects.toThrow('单位成本必须是非负数字')
  })
})

describe('catalog service — suppliers (supplier.write)', () => {
  it('lets SOURCING create a supplier with tenant scope', async () => {
    const repo = new FakeCatalogRepository()
    const audit = new MemoryAuditSink()
    const service = new CatalogService(repo, audit)

    await service.createSupplier(sourcing, { code: 'SUP-1', name: '宁波某厂', rating: '4.5' })

    expect(repo.suppliers[0]?.tenantId).toBe('tenant_1')
    expect(repo.suppliers[0]?.input).toMatchObject({ code: 'SUP-1', name: '宁波某厂', rating: '4.5' })
    expect(audit.events[0]?.action).toBe('supplier.create')
  })

  it('blocks DESIGNER from creating a supplier', async () => {
    const repo = new FakeCatalogRepository()
    const service = new CatalogService(repo, new MemoryAuditSink())
    await expect(service.createSupplier(designer, { code: 'S', name: 'N' })).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('rejects a rating above 5', async () => {
    const repo = new FakeCatalogRepository()
    const service = new CatalogService(repo, new MemoryAuditSink())
    await expect(service.createSupplier(owner, { code: 'S', name: 'N', rating: '9' })).rejects.toThrow('评分必须在 0–5 之间')
  })
})
