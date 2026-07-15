import { describe, expect, it } from 'vitest'
import { R2ObjectStorage } from '@/infrastructure/storage/r2-object-storage'
import type { R2Config } from '@/infrastructure/storage/r2-config'

// 预签名是本地计算（不发网络请求），故负向/正向都能离线断言。
const config: R2Config = {
  accountId: '',
  accessKeyId: 'k',
  secretAccessKey: 's',
  bucket: 'b',
  endpoint: 'http://127.0.0.1:59000',
  forcePathStyle: true,
}

describe('R2ObjectStorage 租户隔离与路径守卫', () => {
  const storage = new R2ObjectStorage(config)

  it('下载签名拒绝跨租户 key', async () => {
    await expect(
      storage.getSignedReadUrl({ tenantId: 'tenant_a', key: 'tenants/tenant_b/x.png', expiresInSeconds: 60 }),
    ).rejects.toThrow('不属于当前租户')
  })

  it('下载签名拒绝非法有效期', async () => {
    await expect(
      storage.getSignedReadUrl({ tenantId: 'tenant_a', key: 'tenants/tenant_a/x.png', expiresInSeconds: 0 }),
    ).rejects.toThrow('有效期')
    await expect(
      storage.getSignedReadUrl({ tenantId: 'tenant_a', key: 'tenants/tenant_a/x.png', expiresInSeconds: 99999 }),
    ).rejects.toThrow('有效期')
  })

  it('上传签名拒绝 .. 越界 keySuffix', async () => {
    await expect(
      storage.getSignedWriteUrl({ tenantId: 'tenant_a', keySuffix: '../evil.png', contentType: 'image/png', expiresInSeconds: 60 }),
    ).rejects.toThrow('非法存储路径')
  })

  it('合法上传签名返回本租户前缀 key 与预签名 URL', async () => {
    const signed = await storage.getSignedWriteUrl({
      tenantId: 'tenant_a',
      keySuffix: 'assets/photo.png',
      contentType: 'image/png',
      expiresInSeconds: 300,
    })
    expect(signed.key).toBe('tenants/tenant_a/assets/photo.png')
    expect(signed.url).toContain('http://127.0.0.1:59000/')
    expect(signed.url).toContain('X-Amz-Signature=')
    expect(signed.url).toContain('tenants/tenant_a/assets/photo.png')
  })

  it('合法下载签名返回预签名 URL', async () => {
    const url = await storage.getSignedReadUrl({
      tenantId: 'tenant_a',
      key: 'tenants/tenant_a/assets/photo.png',
      expiresInSeconds: 300,
    })
    expect(url).toContain('X-Amz-Signature=')
  })
})
