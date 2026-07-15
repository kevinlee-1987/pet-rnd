import type { Prisma, PrismaClient } from '@prisma/client'
import type { AuditEvent, AuditSink } from './audit-event'

export class PrismaAuditSink implements AuditSink {
  constructor(private readonly prisma: PrismaClient) {}

  async record(event: AuditEvent): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        tenantId: event.tenantId,
        actorId: event.actorId,
        action: event.action,
        entityType: event.entityType,
        entityId: event.entityId,
        metadata: event.metadata as Prisma.InputJsonValue | undefined,
        createdAt: event.occurredAt,
      },
    })
  }
}
