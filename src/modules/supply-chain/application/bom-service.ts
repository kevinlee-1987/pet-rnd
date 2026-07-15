import type { AuditSink } from '@/infrastructure/audit/audit-event'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import { isBomItemType, type AddBomLineInput, type BomRepository } from '../domain/bom'

export interface AddLineRequest {
  itemType: string
  itemId?: string
  name?: string
  quantity: string
  unit: string
  unitCost?: string
  wasteRate?: string
}

function positiveDecimal(value: string, label: string): string {
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) throw new Error(`${label}必须是正数`)
  return value.trim()
}

function nonNegativeDecimal(value: string | undefined, label: string): string | undefined {
  if (value === undefined || value.trim() === '') return undefined
  const num = Number(value)
  if (!Number.isFinite(num) || num < 0) throw new Error(`${label}必须是非负数字`)
  return value.trim()
}

/**
 * BOM 应用服务。写操作要求 bom.write 能力并写审计。
 * 加行只允许 DRAFT 版本（由仓储在事务内保证）；冻结经状态机校验。
 */
export class BomService {
  constructor(
    private readonly boms: BomRepository,
    private readonly auditSink: AuditSink,
  ) {}

  async createVersion(
    context: AuthContext,
    projectId: string,
    currency?: string,
  ): Promise<{ bomId: string; version: number }> {
    assertAuthorized(context, 'bom.write')
    const pid = projectId.trim()
    if (!pid) throw new Error('项目 ID 不能为空')

    const exists = await this.boms.projectExists(context.tenantId, pid)
    if (!exists) throw new Error('项目不存在或不属于当前租户')

    const result = await this.boms.createVersion(context.tenantId, pid, currency?.trim() || 'CNY')

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'bom.create-version',
        entityType: 'BomVersion',
        entityId: result.bomId,
        metadata: { projectId: pid, version: result.version },
      }),
    )
    return result
  }

  async addLine(
    context: AuthContext,
    bomId: string,
    request: AddLineRequest,
  ): Promise<{ lineId: string; totalCost: string }> {
    assertAuthorized(context, 'bom.write')
    if (!bomId.trim()) throw new Error('BOM 版本 ID 不能为空')
    if (!isBomItemType(request.itemType)) throw new Error('非法的行类型')

    const input: AddBomLineInput = {
      itemType: request.itemType,
      itemId: request.itemId?.trim() ? request.itemId.trim() : undefined,
      name: request.name?.trim() ? request.name.trim() : undefined,
      quantity: positiveDecimal(request.quantity, '数量'),
      unit: request.unit.trim() || '件',
      unitCost: nonNegativeDecimal(request.unitCost, '单价'),
      wasteRate: nonNegativeDecimal(request.wasteRate, '损耗率'),
    }
    // 自由项必须给名称；引用库条目时可由仓储带出名称。
    if (input.itemType === 'CUSTOM' && !input.name) throw new Error('自由项必须提供名称')

    const result = await this.boms.addLine(context.tenantId, bomId.trim(), input)

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'bom.add-line',
        entityType: 'BomVersion',
        entityId: bomId.trim(),
        metadata: { lineId: result.lineId, itemType: input.itemType, totalCost: result.totalCost },
      }),
    )
    return result
  }

  async freezeVersion(context: AuthContext, bomId: string): Promise<void> {
    assertAuthorized(context, 'bom.write')
    if (!bomId.trim()) throw new Error('BOM 版本 ID 不能为空')

    const result = await this.boms.freezeVersion(context.tenantId, bomId.trim())

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'bom.freeze',
        entityType: 'BomVersion',
        entityId: bomId.trim(),
        metadata: { version: result.version, totalCost: result.totalCost, superseded: result.superseded },
      }),
    )
  }
}
