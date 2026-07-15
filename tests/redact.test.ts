import { describe, expect, it } from 'vitest'
import { redactSensitive } from '@/infrastructure/audit/redact'

describe('敏感字段脱敏', () => {
  it('按 key 名掩码敏感字段', () => {
    const out = redactSensitive({
      apiKey: 'sk-123',
      api_key: 'x',
      token: 't',
      password: 'p',
      Authorization: 'Bearer y',
      secretKey: 's',
      model: 'gpt-4o',
      count: 3,
    })
    expect(out.apiKey).toBe('***REDACTED***')
    expect(out.api_key).toBe('***REDACTED***')
    expect(out.token).toBe('***REDACTED***')
    expect(out.password).toBe('***REDACTED***')
    expect(out.Authorization).toBe('***REDACTED***')
    expect(out.secretKey).toBe('***REDACTED***')
    // 非敏感字段保留
    expect(out.model).toBe('gpt-4o')
    expect(out.count).toBe(3)
  })

  it('递归嵌套对象/数组', () => {
    const out = redactSensitive({ nested: { token: 'a', ok: 1 }, list: [{ secret: 'z', keep: 2 }] })
    expect(out.nested.token).toBe('***REDACTED***')
    expect(out.nested.ok).toBe(1)
    expect(out.list[0].secret).toBe('***REDACTED***')
    expect(out.list[0].keep).toBe(2)
  })

  it('字符串里的邮箱掩码本地部分、保留域名', () => {
    expect(redactSensitive('联系 jan19870622@gmail.com 处理')).toBe('联系 j***@gmail.com 处理')
  })

  it('原始标量原样返回', () => {
    expect(redactSensitive(42)).toBe(42)
    expect(redactSensitive(true)).toBe(true)
    expect(redactSensitive(null)).toBe(null)
  })
})
