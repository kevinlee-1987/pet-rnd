/**
 * 灵感收藏领域契约。
 *
 * 核心不变量：从外部来源快照收藏而来的引用，权利状态一律为 REFERENCE_ONLY，
 * 绝不接受客户端传入的权利等级——外部素材不能被标记为企业自有资产。
 */

/** 外部来源引用只能是 REFERENCE_ONLY，不接受其它取值。 */
export type ReferenceRights = 'REFERENCE_ONLY'
export const EXTERNAL_REFERENCE_RIGHTS: ReferenceRights = 'REFERENCE_ONLY'

export interface SaveInspirationFromSnapshotInput {
  snapshotId: string
  note?: string
  /** 由用例强制写死为 REFERENCE_ONLY，仓储不得接受其它值。 */
  rightsStatus: ReferenceRights
}

export interface SavedInspiration {
  inspirationId: string
  sourceProductId: string
  assetId: string
}

export interface InspirationSummary {
  id: string
  title: string
  note: string | null
  sourceProductId: string | null
  sourceUrl: string | null
  brandName: string | null
  imageUrl: string | null
  rightsStatus: string | null
  assetCount: number
  createdAt: Date
}

export interface InspirationRepository {
  saveFromSnapshot(tenantId: string, input: SaveInspirationFromSnapshotInput): Promise<SavedInspiration>
  listByTenant(tenantId: string, limit: number): Promise<InspirationSummary[]>
}
