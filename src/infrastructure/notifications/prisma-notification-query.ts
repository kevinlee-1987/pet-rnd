import type { PrismaClient } from '@prisma/client'
import type { NotificationQuery, NotificationView } from '@/modules/notifications/domain/notification'

export class PrismaNotificationQuery implements NotificationQuery {
  constructor(private readonly prisma: PrismaClient) {}

  async listForUser(tenantId: string, userId: string, limit = 30): Promise<NotificationView[]> {
    const rows = await this.prisma.notification.findMany({
      where: { tenantId, userId },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 100),
    })
    return rows.map((r) => ({
      id: r.id,
      type: r.type,
      title: r.title,
      body: r.body,
      link: r.link,
      read: r.readAt !== null,
      createdAt: r.createdAt,
    }))
  }

  async unreadCount(tenantId: string, userId: string): Promise<number> {
    return this.prisma.notification.count({ where: { tenantId, userId, readAt: null } })
  }

  async markRead(tenantId: string, userId: string, ids: string[]): Promise<number> {
    if (ids.length === 0) return 0
    const res = await this.prisma.notification.updateMany({
      where: { tenantId, userId, id: { in: ids }, readAt: null },
      data: { readAt: new Date() },
    })
    return res.count
  }

  async markAllRead(tenantId: string, userId: string): Promise<number> {
    const res = await this.prisma.notification.updateMany({
      where: { tenantId, userId, readAt: null },
      data: { readAt: new Date() },
    })
    return res.count
  }
}
