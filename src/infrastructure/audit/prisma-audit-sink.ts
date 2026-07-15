import type { Prisma, PrismaClient } from '@prisma/client'
import type { AuditEvent, AuditSink } from './audit-event'
import { redactSensitive } from './redact'

export class PrismaAuditSink implements AuditSink {
  constructor(private readonly prisma: PrismaClient) {}

  async record(event: AuditEvent): Promise<void> {
    // 落库前脱敏:防止 key/token/密码/邮箱等敏感值写入审计元数据。
    const metadata = event.metadata ? redactSensitive(event.metadata) : undefined
    await this.prisma.auditLog.create({
      data: {
        tenantId: event.tenantId,
        actorId: event.actorId,
        action: event.action,
        entityType: event.entityType,
        entityId: event.entityId,
        metadata: metadata as Prisma.InputJsonValue | undefined,
        createdAt: event.occurredAt,
      },
    })
  }
}
