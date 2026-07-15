import type { Capability, Role } from './capability'
import { assertCapability } from './capability'
import { ForbiddenError, UnauthorizedError } from './auth-errors'

export interface AuthContext {
  tenantId: string
  userId: string
  role: Role
}

export function assertTenantScope(context: AuthContext, objectTenantId: string): void {
  if (!context.tenantId.trim()) throw new UnauthorizedError('认证上下文缺少 tenantId')
  if (context.tenantId !== objectTenantId) throw new ForbiddenError('对象不属于当前租户')
}

export function assertAuthorized(context: AuthContext, capability: Capability): void {
  assertCapability(context.role, capability)
}
