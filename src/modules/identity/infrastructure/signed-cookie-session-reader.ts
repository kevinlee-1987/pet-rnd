import { createHmac, timingSafeEqual } from 'node:crypto'
import type { Session, SessionReader } from '../domain/session'

export const SESSION_COOKIE = 'petrnd_session'
export const TENANT_COOKIE = 'petrnd_tenant'

export interface DevFallback {
  userId: string
  tenantId?: string
}

export interface SignedCookieSessionOptions {
  secret: string
  /**
   * 仅供本地开发：无有效会话 cookie 时，合成一个指向该用户的会话。
   * 注意即便使用 fallback，tenantId 仍需经 MembershipDirectory 校验，
   * 所以伪造 tenant cookie 无法越权。生产环境必须传 null。
   */
  devFallback?: DevFallback | null
}

function parseCookies(header: string | null): Map<string, string> {
  const jar = new Map<string, string>()
  if (!header) return jar
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index === -1) continue
    const name = part.slice(0, index).trim()
    const value = part.slice(index + 1).trim()
    if (name) jar.set(name, decodeURIComponent(value))
  }
  return jar
}

function sign(userId: string, secret: string): string {
  return createHmac('sha256', secret).update(userId).digest('hex')
}

/** token 形如 `${userId}.${hmac}`。签发时用 signSessionToken。 */
export function signSessionToken(userId: string, secret: string): string {
  return `${userId}.${sign(userId, secret)}`
}

function verifySessionToken(token: string, secret: string): string | null {
  const separator = token.lastIndexOf('.')
  if (separator <= 0) return null
  const userId = token.slice(0, separator)
  const providedSig = token.slice(separator + 1)
  const expectedSig = sign(userId, secret)
  const provided = Buffer.from(providedSig)
  const expected = Buffer.from(expectedSig)
  if (provided.length !== expected.length) return null
  if (!timingSafeEqual(provided, expected)) return null
  return userId
}

export class SignedCookieSessionReader implements SessionReader {
  constructor(private readonly options: SignedCookieSessionOptions) {}

  async read(request: Request): Promise<Session | null> {
    const jar = parseCookies(request.headers.get('cookie'))
    const requestedTenantId = jar.get(TENANT_COOKIE) || undefined

    const token = jar.get(SESSION_COOKIE)
    if (token) {
      const userId = verifySessionToken(token, this.options.secret)
      if (userId) return { userId, requestedTenantId }
      // 有 cookie 但签名无效：视为无会话，绝不回退到 fallback，避免伪造绕过。
      return null
    }

    const fallback = this.options.devFallback
    if (fallback) {
      return {
        userId: fallback.userId,
        requestedTenantId: requestedTenantId ?? fallback.tenantId,
      }
    }

    return null
  }
}
