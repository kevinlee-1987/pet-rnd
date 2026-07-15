import { NextResponse } from 'next/server'
import { prisma } from '@/infrastructure/prisma/client'
import {
  SESSION_COOKIE,
  TENANT_COOKIE,
  signSessionToken,
} from '@/modules/identity/infrastructure/signed-cookie-session-reader'
import { getSessionSecret } from '../../_shared/auth'
import { fail } from '../../_shared/json'

export const dynamic = 'force-dynamic'

/**
 * 仅供本地开发：用 email 换取一个签名会话 cookie，验证真实 cookie 鉴权链路。
 * 生产环境一律 404，绝不暴露。tenantId 仍由成员关系决定，这里只签发用户身份。
 */
export async function POST(request: Request) {
  if (process.env.NODE_ENV === 'production') {
    return fail('NOT_FOUND', '未找到', 404)
  }

  try {
    const body = (await request.json().catch(() => ({}))) as { email?: unknown; tenantId?: unknown }
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    if (!email) return fail('EMAIL_REQUIRED', 'email 不能为空', 400)

    const user = await prisma.user.findUnique({ where: { email }, select: { id: true } })
    if (!user) return fail('USER_NOT_FOUND', '用户不存在', 404)

    const token = signSessionToken(user.id, getSessionSecret())
    const response = NextResponse.json({ ok: true, data: { userId: user.id } })
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
    })
    if (typeof body.tenantId === 'string' && body.tenantId.trim()) {
      response.cookies.set(TENANT_COOKIE, body.tenantId.trim(), {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
      })
    }
    return response
  } catch (error) {
    const message = error instanceof Error ? error.message : '登录失败'
    return fail('DEV_LOGIN_FAILED', message, 400)
  }
}
