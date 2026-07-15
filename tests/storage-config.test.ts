import { describe, expect, it } from 'vitest'
import { readR2Config, resolveEndpoint } from '@/infrastructure/storage/r2-config'

describe('R2/S3 存储配置', () => {
  it('有自定义端点（MinIO）时不要求 accountId，默认 path-style', () => {
    const config = readR2Config({
      R2_ENDPOINT: 'http://127.0.0.1:59000',
      R2_ACCESS_KEY_ID: 'k',
      R2_SECRET_ACCESS_KEY: 's',
      R2_BUCKET: 'b',
    })
    expect(config.endpoint).toBe('http://127.0.0.1:59000')
    expect(config.forcePathStyle).toBe(true)
    expect(resolveEndpoint(config)).toBe('http://127.0.0.1:59000')
  })

  it('可用 R2_FORCE_PATH_STYLE=false 关闭 path-style', () => {
    const config = readR2Config({
      R2_ENDPOINT: 'http://127.0.0.1:59000',
      R2_FORCE_PATH_STYLE: 'false',
      R2_ACCESS_KEY_ID: 'k',
      R2_SECRET_ACCESS_KEY: 's',
      R2_BUCKET: 'b',
    })
    expect(config.forcePathStyle).toBe(false)
  })

  it('无自定义端点时用 accountId 拼 Cloudflare R2 端点、path-style 关', () => {
    const config = readR2Config({
      R2_ACCOUNT_ID: 'acc123',
      R2_ACCESS_KEY_ID: 'k',
      R2_SECRET_ACCESS_KEY: 's',
      R2_BUCKET: 'b',
    })
    expect(config.forcePathStyle).toBe(false)
    expect(resolveEndpoint(config)).toBe('https://acc123.r2.cloudflarestorage.com')
  })

  it('无端点且无 accountId 直接报错', () => {
    expect(() =>
      readR2Config({ R2_ACCESS_KEY_ID: 'k', R2_SECRET_ACCESS_KEY: 's', R2_BUCKET: 'b' }),
    ).toThrow('R2_ACCOUNT_ID 未配置')
  })

  it('缺 key/bucket 报对应错误', () => {
    expect(() => readR2Config({ R2_ENDPOINT: 'http://x', R2_SECRET_ACCESS_KEY: 's', R2_BUCKET: 'b' })).toThrow(
      'R2_ACCESS_KEY_ID 未配置',
    )
    expect(() => readR2Config({ R2_ENDPOINT: 'http://x', R2_ACCESS_KEY_ID: 'k', R2_SECRET_ACCESS_KEY: 's' })).toThrow(
      'R2_BUCKET 未配置',
    )
  })
})
