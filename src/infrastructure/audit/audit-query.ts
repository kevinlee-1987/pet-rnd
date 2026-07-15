/** 审计日志只读查询契约（写入见 audit-event.ts / PrismaAuditSink）。 */

export interface AuditLogEntry {
  id: string
  actorId: string | null
  action: string
  entityType: string
  entityId: string
  metadata: unknown
  createdAt: Date
}

export interface AuditLogFilter {
  action?: string
  actorId?: string
  entityType?: string
  from?: Date
  to?: Date
  /** 返回上限，默认 100，最大 500。 */
  limit?: number
}

export interface AuditLogQuery {
  /** 按租户查审计日志，逐条按 createdAt 倒序；一律强制 tenantId 作用域。 */
  list(tenantId: string, filter: AuditLogFilter): Promise<AuditLogEntry[]>
  /** 该租户出现过的 action 去重列表（供筛选下拉）。 */
  distinctActions(tenantId: string): Promise<string[]>
}
