import type { Prisma, PrismaClient } from '@prisma/client'
import type { AuditLogEntry, AuditLogFilter, AuditLogQuery } from './audit-query'

const DEFAULT_LIMIT = 100
const MAX_LIMIT = 500

export class PrismaAuditQuery implements AuditLogQuery {
  constructor(private readonly prisma: PrismaClient) {}

  async list(tenantId: string, filter: AuditLogFilter): Promise<AuditLogEntry[]> {
    const where: Prisma.AuditLogWhereInput = { tenantId }
    if (filter.action) where.action = filter.action
    if (filter.actorId) where.actorId = filter.actorId
    if (filter.entityType) where.entityType = filter.entityType
    if (filter.from || filter.to) {
      where.createdAt = {
        ...(filter.from ? { gte: filter.from } : {}),
        ...(filter.to ? { lte: filter.to } : {}),
      }
    }

    const rows = await this.prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(filter.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT),
    })

    return rows.map((row) => ({
      id: row.id,
      actorId: row.actorId,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      metadata: row.metadata,
      createdAt: row.createdAt,
    }))
  }

  async distinctActions(tenantId: string): Promise<string[]> {
    const rows = await this.prisma.auditLog.findMany({
      where: { tenantId },
      distinct: ['action'],
      select: { action: true },
      orderBy: { action: 'asc' },
    })
    return rows.map((r) => r.action)
  }
}
