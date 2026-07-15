import type { AuditSink } from '@/infrastructure/audit/audit-event'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import type { Capability } from '@/modules/identity/domain/capability'
import type { CatalogItemInput, CatalogRepository, ProcessInput, SupplierInput } from '../domain/catalog'

export interface ItemRequest {
  code: string
  name: string
  category: string
  spec?: Readonly<Record<string, unknown>>
  unitCost?: string
  currency?: string
}

export interface ProcessRequest {
  code: string
  name: string
  category: string
  constraints?: Readonly<Record<string, unknown>>
  risks?: Readonly<Record<string, unknown>>
}

export interface SupplierRequest {
  code: string
  name: string
  capabilities?: Readonly<Record<string, unknown>>
  rating?: string
}

function requireField(value: string, label: string): string {
  const trimmed = value.trim()
  if (!trimmed) throw new Error(`${label}不能为空`)
  return trimmed
}

function optionalDecimal(value: string | undefined, label: string): string | undefined {
  if (value === undefined || value.trim() === '') return undefined
  const num = Number(value)
  if (!Number.isFinite(num) || num < 0) throw new Error(`${label}必须是非负数字`)
  return value.trim()
}

/**
 * 供应链参考库应用服务。材料/配件/工艺属 bom.write（喂给 BOM），供应商属 supplier.write。
 * code 唯一冲突由仓储抛出友好错误；全部写审计。
 */
export class CatalogService {
  constructor(
    private readonly catalog: CatalogRepository,
    private readonly auditSink: AuditSink,
  ) {}

  private async audit(context: AuthContext, action: string, entityType: string, entityId: string, code: string) {
    await this.auditSink.record(
      auditEventFromContext(context, { action, entityType, entityId, metadata: { code } }),
    )
  }

  private normalizeItem(request: ItemRequest, costLabel: string): CatalogItemInput {
    return {
      code: requireField(request.code, '编号'),
      name: requireField(request.name, '名称'),
      category: requireField(request.category, '类别'),
      spec: request.spec,
      unitCost: optionalDecimal(request.unitCost, costLabel),
      currency: request.currency?.trim() ? request.currency.trim() : undefined,
    }
  }

  async createMaterial(context: AuthContext, request: ItemRequest): Promise<{ id: string }> {
    assertAuthorized(context, 'bom.write' satisfies Capability)
    const input = this.normalizeItem(request, '单位成本')
    const result = await this.catalog.createMaterial(context.tenantId, input)
    await this.audit(context, 'material.create', 'Material', result.id, input.code)
    return result
  }

  async createComponent(context: AuthContext, request: ItemRequest): Promise<{ id: string }> {
    assertAuthorized(context, 'bom.write' satisfies Capability)
    const input = this.normalizeItem(request, '单位成本')
    const result = await this.catalog.createComponent(context.tenantId, input)
    await this.audit(context, 'component.create', 'Component', result.id, input.code)
    return result
  }

  async createProcess(context: AuthContext, request: ProcessRequest): Promise<{ id: string }> {
    assertAuthorized(context, 'bom.write' satisfies Capability)
    const input: ProcessInput = {
      code: requireField(request.code, '编号'),
      name: requireField(request.name, '名称'),
      category: requireField(request.category, '类别'),
      constraints: request.constraints,
      risks: request.risks,
    }
    const result = await this.catalog.createProcess(context.tenantId, input)
    await this.audit(context, 'process.create', 'ManufacturingProcess', result.id, input.code)
    return result
  }

  async createSupplier(context: AuthContext, request: SupplierRequest): Promise<{ id: string }> {
    assertAuthorized(context, 'supplier.write' satisfies Capability)
    const rating = optionalDecimal(request.rating, '评分')
    if (rating !== undefined && Number(rating) > 5) throw new Error('评分必须在 0–5 之间')
    const input: SupplierInput = {
      code: requireField(request.code, '编号'),
      name: requireField(request.name, '名称'),
      capabilities: request.capabilities,
      rating,
    }
    const result = await this.catalog.createSupplier(context.tenantId, input)
    await this.audit(context, 'supplier.create', 'Supplier', result.id, input.code)
    return result
  }
}
