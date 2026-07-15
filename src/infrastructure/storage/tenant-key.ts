export function tenantStorageKey(tenantId: string, suffix: string): string {
  if (!tenantId.trim()) throw new Error('tenantId 不能为空')
  const normalized = suffix.replaceAll('\\', '/').replace(/^\/+/, '')
  if (!normalized || normalized.split('/').includes('..')) throw new Error('非法存储路径')
  return `tenants/${tenantId}/${normalized}`
}

export function assertTenantStorageKey(tenantId: string, key: string): void {
  const prefix = `tenants/${tenantId}/`
  if (!tenantId.trim()) throw new Error('tenantId 不能为空')
  if (!key.startsWith(prefix)) throw new Error('存储路径不属于当前租户')
  if (key.split('/').includes('..')) throw new Error('非法存储路径')
}
