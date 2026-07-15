import type { Role } from './capability'

/**
 * Session 只标识“用户是谁”。它绝不携带可信的 tenantId。
 * requestedTenantId 是客户端表达的“希望在哪个租户下操作”的意向，
 * 必须在服务端用 MembershipDirectory 校验后才可采信。
 */
export interface Session {
  userId: string
  requestedTenantId?: string
}

export interface SessionReader {
  /** 从请求中解析会话；无有效会话返回 null。 */
  read(request: Request): Promise<Session | null>
}

/** 用户在某个租户下的成员关系（tenantId + 角色）。 */
export interface MembershipRecord {
  tenantId: string
  role: Role
}

export interface MembershipDirectory {
  /** 列出该用户的全部成员关系。tenantId 只来自这里，永不来自客户端。 */
  listForUser(userId: string): Promise<MembershipRecord[]>
}
