/**
 * 敏感字段日志脱敏。审计元数据/日志落库前统一过一遍,防止 API Key、令牌、密码、
 * 邮箱等敏感值意外写入审计表。按 key 名匹配(大小写不敏感),值一律替换为掩码。
 */

const SENSITIVE_KEY_RE = /(api[-_]?key|secret|token|password|passwd|authorization|auth|credential|cookie|session|private[-_]?key)/i
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi

const MASK = '***REDACTED***'
const MAX_DEPTH = 6

/** 邮箱保留域名、掩码本地部分:a***@x.com。 */
function maskEmails(text: string): string {
  return text.replace(EMAIL_RE, (m) => {
    const [local, domain] = m.split('@')
    const head = local.slice(0, 1)
    return `${head}***@${domain}`
  })
}

export function redactSensitive<T>(value: T, depth = 0): T {
  if (depth > MAX_DEPTH) return value
  if (typeof value === 'string') return maskEmails(value) as unknown as T
  if (Array.isArray(value)) return value.map((v) => redactSensitive(v, depth + 1)) as unknown as T
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEY_RE.test(k) ? MASK : redactSensitive(v, depth + 1)
    }
    return out as unknown as T
  }
  return value
}
