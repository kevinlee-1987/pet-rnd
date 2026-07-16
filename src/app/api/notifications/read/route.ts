import { prisma } from '@/infrastructure/prisma/client'
import { PrismaNotificationQuery } from '@/infrastructure/notifications/prisma-notification-query'
import { failFromError, getServerAuthContext } from '../../_shared/auth'
import { ok } from '../../_shared/json'

export const dynamic = 'force-dynamic'

/** 标记通知已读。{ all: true } 全部已读,或 { ids: [...] } 指定。只影响本人。 */
export async function POST(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const body = (await request.json().catch(() => ({}))) as { all?: unknown; ids?: unknown }
    const query = new PrismaNotificationQuery(prisma)
    let updated: number
    if (body.all === true) {
      updated = await query.markAllRead(context.tenantId, context.userId)
    } else {
      const ids = Array.isArray(body.ids) ? body.ids.filter((i): i is string => typeof i === 'string') : []
      updated = await query.markRead(context.tenantId, context.userId, ids)
    }
    return ok({ updated })
  } catch (error) {
    return failFromError(error, 'NOTIFICATIONS_READ_MARK_FAILED', '标记已读失败', 400)
  }
}
