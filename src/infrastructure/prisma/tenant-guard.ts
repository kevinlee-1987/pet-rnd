import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { assertTenantScope } from '@/modules/identity/domain/auth-context'

export interface TenantScopedRecord {
  tenantId: string
}

export function assertTenantRecord<TRecord extends TenantScopedRecord>(
  context: AuthContext,
  record: TRecord | null,
): TRecord {
  if (!record) throw new Error('对象不存在')
  assertTenantScope(context, record.tenantId)
  return record
}

export function tenantWhere(context: AuthContext): { tenantId: string } {
  if (!context.tenantId.trim()) throw new Error('认证上下文缺少 tenantId')
  return { tenantId: context.tenantId }
}
