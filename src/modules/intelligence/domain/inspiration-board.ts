/**
 * 灵感板领域契约。灵感板把多个灵感引用组织在一起，不取得任何外部资产所有权。
 * 所有操作强制按租户归属校验：板与灵感都必须属于同一租户，跨租户 ID 一律拒绝。
 */

export interface CreateInspirationBoardInput {
  name: string
  note?: string
}

export interface InspirationBoardSummary {
  id: string
  name: string
  note: string | null
  itemCount: number
  createdAt: Date
}

export interface BoardInspirationView {
  inspirationId: string
  title: string
  sourceUrl: string | null
  brandName: string | null
  position: number
}

export interface InspirationBoardDetail {
  id: string
  name: string
  note: string | null
  createdAt: Date
  items: BoardInspirationView[]
}

export interface InspirationBoardRepository {
  create(tenantId: string, input: CreateInspirationBoardInput): Promise<{ boardId: string }>
  list(tenantId: string, limit: number): Promise<InspirationBoardSummary[]>
  getDetail(tenantId: string, boardId: string): Promise<InspirationBoardDetail | null>
  /** 幂等：重复加入同一灵感不会报错也不会重复。 */
  addItem(tenantId: string, boardId: string, inspirationId: string): Promise<void>
  removeItem(tenantId: string, boardId: string, inspirationId: string): Promise<void>
}
