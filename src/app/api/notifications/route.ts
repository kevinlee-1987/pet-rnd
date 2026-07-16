import { prisma } from '@/infrastructure/prisma/client'
import { PrismaNotificationQuery } from '@/infrastructure/notifications/prisma-notification-query'
import { failFromError, getServerAuthContext } from '../_shared/auth'
import { ok } from '../_shared/json'

export const dynamic = 'force-dynamic'

/** 当前用户的通知(列表 + 未读数)。租户 + 用户作用域。 */
export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const query = new PrismaNotificationQuery(prisma)
    const [items, unread] = await Promise.all([
      query.listForUser(context.tenantId, context.userId, 30),
      query.unreadCount(context.tenantId, context.userId),
    ])
    return ok({
      unread,
      notifications: items.map((n) => ({ ...n, createdAt: n.createdAt.toISOString() })),
    })
  } catch (error) {
    return failFromError(error, 'NOTIFICATIONS_READ_FAILED', '通知读取失败')
  }
}
