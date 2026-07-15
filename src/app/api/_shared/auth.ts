import { prisma } from '@/infrastructure/prisma/client'
import { AuthContextResolver } from '@/modules/identity/application/auth-context-resolver'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { isAuthError } from '@/modules/identity/domain/auth-errors'
import { PrismaMembershipDirectory } from '@/modules/identity/infrastructure/prisma-membership-directory'
import {
  SignedCookieSessionReader,
  type DevFallback,
} from '@/modules/identity/infrastructure/signed-cookie-session-reader'
import { fail } from './json'
import type { NextResponse } from 'next/server'
import { headers } from 'next/headers'

const DEV_SESSION_SECRET = 'pet-rnd-dev-insecure-secret'

function isProduction(): boolean {
  return process.env.NODE_ENV === 'production'
}

/** 会话签名密钥。生产环境必须显式配置，缺失即拒绝启动鉴权。 */
export function getSessionSecret(): string {
  const secret = process.env.AUTH_SESSION_SECRET
  if (secret && secret.trim()) return secret
  if (isProduction()) {
    throw new Error('生产环境必须设置 AUTH_SESSION_SECRET')
  }
  return DEV_SESSION_SECRET
}

function getDevFallback(): DevFallback | null {
  // 生产环境永不启用 fallback；开发环境默认启用，可用 AUTH_ALLOW_DEV_FALLBACK=false 关闭。
  if (isProduction()) return null
  if (process.env.AUTH_ALLOW_DEV_FALLBACK === 'false') return null
  return {
    userId: process.env.DEV_USER_ID || 'user_dev_owner',
    tenantId: process.env.DEV_TENANT_ID || undefined,
  }
}

let resolver: AuthContextResolver | null = null

function getResolver(): AuthContextResolver {
  if (resolver) return resolver
  resolver = new AuthContextResolver(
    new SignedCookieSessionReader({
      secret: getSessionSecret(),
      devFallback: getDevFallback(),
    }),
    new PrismaMembershipDirectory(prisma),
  )
  return resolver
}

/**
 * 解析当前请求的认证上下文。tenantId 由服务端成员关系决定，绝不接受客户端传入。
 * 无会话抛 UnauthorizedError(401)，越权抛 ForbiddenError(403)。
 */
export async function getServerAuthContext(request: Request): Promise<AuthContext> {
  return getResolver().resolve(request)
}

/**
 * 服务端组件（页面）用：从 next/headers 取 cookie 构造请求再解析上下文。
 * 与路由使用同一条解析链，保证 tenantId 一律来自服务端成员关系。
 */
export async function getPageAuthContext(): Promise<AuthContext> {
  const headerList = await headers()
  const cookie = headerList.get('cookie') ?? ''
  const request = new Request('http://internal.local/', { headers: { cookie } })
  return getResolver().resolve(request)
}

/** 页面用：无会话/越权时返回 null，交由页面渲染登录或无权限状态。 */
export async function tryGetPageAuthContext(): Promise<AuthContext | null> {
  try {
    return await getPageAuthContext()
  } catch (error) {
    if (isAuthError(error)) return null
    throw error
  }
}

/**
 * 统一错误响应：鉴权错误映射到 401/403，其余用调用方给定的兜底 code/message/status。
 */
export function failFromError(
  error: unknown,
  fallbackCode: string,
  fallbackMessage: string,
  fallbackStatus = 500,
): NextResponse {
  if (isAuthError(error)) return fail(error.code, error.message, error.status)
  const message = error instanceof Error ? error.message : fallbackMessage
  return fail(fallbackCode, message, fallbackStatus)
}
