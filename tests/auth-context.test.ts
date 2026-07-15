import { describe, expect, it } from 'vitest'
import { AuthContextResolver } from '@/modules/identity/application/auth-context-resolver'
import { assertAuthorized, assertTenantScope } from '@/modules/identity/domain/auth-context'
import { ForbiddenError, UnauthorizedError, isAuthError } from '@/modules/identity/domain/auth-errors'
import type { MembershipDirectory, MembershipRecord, Session, SessionReader } from '@/modules/identity/domain/session'
import {
  SignedCookieSessionReader,
  signSessionToken,
} from '@/modules/identity/infrastructure/signed-cookie-session-reader'

class StubSessionReader implements SessionReader {
  constructor(private readonly session: Session | null) {}
  async read(): Promise<Session | null> {
    return this.session
  }
}

class StubMembershipDirectory implements MembershipDirectory {
  constructor(private readonly records: Record<string, MembershipRecord[]>) {}
  async listForUser(userId: string): Promise<MembershipRecord[]> {
    return this.records[userId] ?? []
  }
}

const memberships = new StubMembershipDirectory({
  user_1: [{ tenantId: 'tenant_1', role: 'OWNER' }],
  user_multi: [
    { tenantId: 'tenant_a', role: 'DESIGNER' },
    { tenantId: 'tenant_b', role: 'SOURCING' },
  ],
})

function resolverWithSession(session: Session | null): AuthContextResolver {
  return new AuthContextResolver(new StubSessionReader(session), memberships)
}

describe('AuthContextResolver', () => {
  it('rejects requests without a session as unauthorized', async () => {
    const resolver = resolverWithSession(null)
    await expect(resolver.resolve(new Request('http://x/'))).rejects.toBeInstanceOf(UnauthorizedError)
  })

  it('rejects authenticated users with no membership as forbidden', async () => {
    const resolver = resolverWithSession({ userId: 'user_orphan' })
    await expect(resolver.resolve(new Request('http://x/'))).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('derives tenantId from membership, not from the client', async () => {
    const resolver = resolverWithSession({ userId: 'user_1' })
    const context = await resolver.resolve(new Request('http://x/'))
    expect(context).toEqual({ tenantId: 'tenant_1', userId: 'user_1', role: 'OWNER' })
  })

  it('rejects a requestedTenantId the user is not a member of', async () => {
    // 关键越权测试：客户端伪造 tenant_1，但 user_multi 不属于 tenant_1。
    const resolver = resolverWithSession({ userId: 'user_multi', requestedTenantId: 'tenant_1' })
    await expect(resolver.resolve(new Request('http://x/'))).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('honors a requestedTenantId that matches a real membership', async () => {
    const resolver = resolverWithSession({ userId: 'user_multi', requestedTenantId: 'tenant_b' })
    const context = await resolver.resolve(new Request('http://x/'))
    expect(context).toEqual({ tenantId: 'tenant_b', userId: 'user_multi', role: 'SOURCING' })
  })

  it('falls back to the first membership when no tenant is requested', async () => {
    const resolver = resolverWithSession({ userId: 'user_multi' })
    const context = await resolver.resolve(new Request('http://x/'))
    expect(context.tenantId).toBe('tenant_a')
  })
})

describe('capability and tenant scope', () => {
  it('blocks a VIEWER from source management with a forbidden error', () => {
    expect(() =>
      assertAuthorized({ tenantId: 't', userId: 'u', role: 'VIEWER' }, 'source.manage'),
    ).toThrow(ForbiddenError)
  })

  it('allows an OWNER to manage sources', () => {
    expect(() =>
      assertAuthorized({ tenantId: 't', userId: 'u', role: 'OWNER' }, 'source.manage'),
    ).not.toThrow()
  })

  it('blocks cross-tenant object access', () => {
    expect(() =>
      assertTenantScope({ tenantId: 'tenant_1', userId: 'u', role: 'OWNER' }, 'tenant_2'),
    ).toThrow(ForbiddenError)
  })

  it('flags missing tenant as unauthorized', () => {
    expect(() =>
      assertTenantScope({ tenantId: '  ', userId: 'u', role: 'OWNER' }, 'tenant_2'),
    ).toThrow(UnauthorizedError)
  })
})

describe('SignedCookieSessionReader', () => {
  const secret = 'unit-test-secret'

  function requestWithCookie(cookie: string): Request {
    return new Request('http://x/', { headers: { cookie } })
  }

  it('accepts a validly signed session token', async () => {
    const reader = new SignedCookieSessionReader({ secret, devFallback: null })
    const token = signSessionToken('user_1', secret)
    const session = await reader.read(requestWithCookie(`petrnd_session=${token}`))
    expect(session).toEqual({ userId: 'user_1', requestedTenantId: undefined })
  })

  it('rejects a token signed with a different secret', async () => {
    const reader = new SignedCookieSessionReader({ secret, devFallback: null })
    const forged = signSessionToken('user_1', 'other-secret')
    const session = await reader.read(requestWithCookie(`petrnd_session=${forged}`))
    expect(session).toBeNull()
  })

  it('rejects a tampered userId whose signature no longer matches', async () => {
    const reader = new SignedCookieSessionReader({ secret, devFallback: null })
    const token = signSessionToken('user_1', secret)
    const tampered = token.replace('user_1', 'user_admin')
    const session = await reader.read(requestWithCookie(`petrnd_session=${tampered}`))
    expect(session).toBeNull()
  })

  it('does not fall back when an invalid token is present', async () => {
    const reader = new SignedCookieSessionReader({ secret, devFallback: { userId: 'user_dev' } })
    const session = await reader.read(requestWithCookie('petrnd_session=garbage'))
    expect(session).toBeNull()
  })

  it('uses dev fallback only when no session cookie is present', async () => {
    const reader = new SignedCookieSessionReader({ secret, devFallback: { userId: 'user_dev', tenantId: 'tenant_dev' } })
    const session = await reader.read(new Request('http://x/'))
    expect(session).toEqual({ userId: 'user_dev', requestedTenantId: 'tenant_dev' })
  })

  it('lets a tenant cookie override the fallback tenant hint (still validated downstream)', async () => {
    const reader = new SignedCookieSessionReader({ secret, devFallback: { userId: 'user_dev', tenantId: 'tenant_dev' } })
    const session = await reader.read(requestWithCookie('petrnd_tenant=tenant_other'))
    expect(session).toEqual({ userId: 'user_dev', requestedTenantId: 'tenant_other' })
  })
})

describe('isAuthError', () => {
  it('recognizes auth errors and ignores generic errors', () => {
    expect(isAuthError(new UnauthorizedError())).toBe(true)
    expect(isAuthError(new ForbiddenError())).toBe(true)
    expect(isAuthError(new Error('boom'))).toBe(false)
  })
})
