import assert from 'node:assert/strict'
import { R2ObjectStorage } from '../src/infrastructure/storage/r2-object-storage'
import { readR2Config } from '../src/infrastructure/storage/r2-config'

/** 缺 key 判定：有自定义端点（MinIO）时不要求 accountId，否则走 Cloudflare 需要 accountId。 */
function missingR2Keys(): string[] {
  const base = ['R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET']
  if (!process.env.R2_ENDPOINT) base.unshift('R2_ACCOUNT_ID')
  return base.filter((key) => !process.env[key])
}

const missing = missingR2Keys()
if (missing.length > 0) {
  process.stdout.write(`跳过 R2 契约测试，缺少环境变量：${missing.join(', ')}\n`)
  process.exit(0)
}

const tenantId = process.env.R2_CONTRACT_TENANT_ID || 'contract-test-tenant'
const suffix = `contract-tests/${Date.now()}-${crypto.randomUUID()}.txt`
const body = `pet-rnd-r2-contract:${new Date().toISOString()}`
const storage = new R2ObjectStorage(readR2Config())

// 1) 直接 putObject → 预签名读回 → 跨租户读拒绝
const stored = await storage.putObject({
  tenantId,
  keySuffix: suffix,
  body,
  contentType: 'text/plain; charset=utf-8',
  metadata: { purpose: 'contract-test' },
})

try {
  assert.ok(stored.key.startsWith(`tenants/${tenantId}/`))

  const signedUrl = await storage.getSignedReadUrl({ tenantId, key: stored.key, expiresInSeconds: 60 })
  const response = await fetch(signedUrl)
  assert.equal(response.ok, true)
  assert.equal(await response.text(), body)

  await assert.rejects(
    () => storage.getSignedReadUrl({ tenantId: 'other-tenant', key: stored.key, expiresInSeconds: 60 }),
    /不属于当前租户/,
  )

  // 2) 预签名上传 URL 直传 → 预签名下载读回（覆盖 getSignedWriteUrl 全链路）
  const uploadSuffix = `contract-tests/${Date.now()}-upload-${crypto.randomUUID()}.txt`
  const uploadBody = `pet-rnd-upload:${new Date().toISOString()}`
  const upload = await storage.getSignedWriteUrl({
    tenantId,
    keySuffix: uploadSuffix,
    contentType: 'text/plain; charset=utf-8',
    expiresInSeconds: 60,
  })
  assert.ok(upload.key.startsWith(`tenants/${tenantId}/`))
  const putRes = await fetch(upload.url, {
    method: 'PUT',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    body: uploadBody,
  })
  assert.equal(putRes.ok, true, `预签名上传失败 HTTP ${putRes.status}`)
  const readBack = await fetch(await storage.getSignedReadUrl({ tenantId, key: upload.key, expiresInSeconds: 60 }))
  assert.equal(await readBack.text(), uploadBody)

  // 3) 越界 keySuffix 被拒（.. 逃逸）
  await assert.rejects(
    () => storage.getSignedWriteUrl({ tenantId, keySuffix: '../evil.txt', contentType: 'text/plain', expiresInSeconds: 60 }),
    /非法存储路径/,
  )

  await storage.deleteObject(tenantId, upload.key)
} finally {
  await storage.deleteObject(tenantId, stored.key)
}

process.stdout.write(`R2/S3 契约测试通过：${stored.key}\n`)
