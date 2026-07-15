import { describe, expect, it } from 'vitest'
import { assertTenantRecord, tenantWhere } from '@/infrastructure/prisma/tenant-guard'
import { assertTenantScope, assertAuthorized } from '@/modules/identity/domain/auth-context'
import { ForbiddenError, UnauthorizedError } from '@/modules/identity/domain/auth-errors'
import type { AuthContext } from '@/modules/identity/domain/auth-context'

const tenantA: AuthContext = { tenantId: 'tenant_a', userId: 'user_a', role: 'OWNER' }
const viewerA: AuthContext = { tenantId: 'tenant_a', userId: 'user_v', role: 'VIEWER' }

describe('租户隔离守卫', () => {
  it('assertTenantRecord:本租户记录放行,跨租户/不存在拒绝', () => {
    const rec = assertTenantRecord(tenantA, { tenantId: 'tenant_a', name: 'x' })
    expect(rec.name).toBe('x')
    expect(() => assertTenantRecord(tenantA, { tenantId: 'tenant_b' })).toThrow(ForbiddenError)
    expect(() => assertTenantRecord(tenantA, null)).toThrow('对象不存在')
  })

  it('tenantWhere:返回本租户过滤条件,空 tenantId 拒绝', () => {
    expect(tenantWhere(tenantA)).toEqual({ tenantId: 'tenant_a' })
    expect(() => tenantWhere({ ...tenantA, tenantId: '  ' })).toThrow('缺少 tenantId')
  })

  it('assertTenantScope:同租户放行,跨租户 403,空 tenantId 401', () => {
    expect(() => assertTenantScope(tenantA, 'tenant_a')).not.toThrow()
    expect(() => assertTenantScope(tenantA, 'tenant_b')).toThrow(ForbiddenError)
    expect(() => assertTenantScope({ ...tenantA, tenantId: '' }, 'tenant_a')).toThrow(UnauthorizedError)
  })

  it('能力守卫:OWNER 放行,VIEWER 缺能力 403', () => {
    expect(() => assertAuthorized(tenantA, 'project.write')).not.toThrow()
    expect(() => assertAuthorized(viewerA, 'project.write')).toThrow(ForbiddenError)
    expect(() => assertAuthorized(viewerA, 'audit.read')).toThrow(ForbiddenError)
  })

  it('跨租户越权样例:B 租户上下文不能操作 A 的对象', () => {
    const tenantB: AuthContext = { tenantId: 'tenant_b', userId: 'u_b', role: 'OWNER' }
    // 即便是 OWNER,跨租户对象一律拒绝(数据隔离在租户维度,不是角色维度)。
    expect(() => assertTenantRecord(tenantB, { tenantId: 'tenant_a' })).toThrow(ForbiddenError)
    expect(() => assertTenantScope(tenantB, 'tenant_a')).toThrow(ForbiddenError)
  })
})
