import type { PrismaClient } from '@prisma/client'
import type { NotificationInput, NotificationSink } from '@/modules/notifications/domain/notification'

export class PrismaNotificationSink implements NotificationSink {
  constructor(private readonly prisma: PrismaClient) {}

  async notify(input: NotificationInput): Promise<void> {
    await this.prisma.notification.create({
      data: {
        tenantId: input.tenantId,
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body,
        entityType: input.entityType,
        entityId: input.entityId,
        link: input.link,
      },
    })
  }

  async notifyMany(inputs: readonly NotificationInput[]): Promise<void> {
    if (inputs.length === 0) return
    await this.prisma.notification.createMany({
      data: inputs.map((i) => ({
        tenantId: i.tenantId,
        userId: i.userId,
        type: i.type,
        title: i.title,
        body: i.body,
        entityType: i.entityType,
        entityId: i.entityId,
        link: i.link,
      })),
    })
  }
}
