import type { BomVersionStatus } from './bom-version-state'

/**
 * BOM 版本与行领域契约。
 * 行成本 = 数量 × 单价 × (1 + 损耗率)；版本总成本 = 各行成本之和。
 * 金额用字符串承载（底层 Decimal）。只有 DRAFT 版本可加行；冻结取代同项目旧冻结。
 */

export const bomItemTypes = ['MATERIAL', 'COMPONENT', 'PROCESS', 'CUSTOM'] as const
export type BomItemType = (typeof bomItemTypes)[number]

export function isBomItemType(value: string): value is BomItemType {
  return (bomItemTypes as readonly string[]).includes(value)
}

export interface AddBomLineInput {
  itemType: BomItemType
  /** 引用库条目 id（MATERIAL/COMPONENT/PROCESS 时可选，用于带出名称/单价）。 */
  itemId?: string
  name?: string
  quantity: string
  unit: string
  unitCost?: string
  wasteRate?: string
}

export interface BomLineView {
  id: string
  itemType: string
  itemId: string | null
  name: string
  quantity: string
  unit: string
  unitCost: string | null
  wasteRate: string | null
  lineCost: string
  position: number
}

export interface BomVersionSummary {
  id: string
  version: number
  status: BomVersionStatus
  totalCost: string | null
  currency: string | null
  lineCount: number
  createdAt: Date
}

export interface BomVersionDetail {
  id: string
  version: number
  status: BomVersionStatus
  totalCost: string | null
  currency: string | null
  createdAt: Date
  lines: BomLineView[]
}

export interface BomRepository {
  projectExists(tenantId: string, projectId: string): Promise<boolean>
  createVersion(
    tenantId: string,
    projectId: string,
    currency: string,
  ): Promise<{ bomId: string; version: number }>
  /** 仅 DRAFT 可加行；返回加行后的版本总成本。 */
  addLine(tenantId: string, bomId: string, input: AddBomLineInput): Promise<{ lineId: string; totalCost: string }>
  freezeVersion(
    tenantId: string,
    bomId: string,
  ): Promise<{ version: number; totalCost: string; superseded: number }>
  listByProject(tenantId: string, projectId: string): Promise<BomVersionSummary[]>
  getDetail(tenantId: string, bomId: string): Promise<BomVersionDetail | null>
}
