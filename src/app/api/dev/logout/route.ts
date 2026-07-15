import { NextResponse } from 'next/server'
import {
  SESSION_COOKIE,
  TENANT_COOKIE,
} from '@/modules/identity/infrastructure/signed-cookie-session-reader'
import { fail } from '../../_shared/json'

export const dynamic = 'force-dynamic'

/** 仅供本地开发：清除会话 cookie。生产环境 404。 */
export async function POST() {
  if (process.env.NODE_ENV === 'production') {
    return fail('NOT_FOUND', '未找到', 404)
  }
  const response = NextResponse.json({ ok: true, data: { cleared: true } })
  response.cookies.delete(SESSION_COOKIE)
  response.cookies.delete(TENANT_COOKIE)
  return response
}
