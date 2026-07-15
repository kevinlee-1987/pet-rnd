import type { PrismaClient } from '@prisma/client'
import type { MembershipDirectory, MembershipRecord } from '../domain/session'

export class PrismaMembershipDirectory implements MembershipDirectory {
  constructor(private readonly prisma: PrismaClient) {}

  async listForUser(userId: string): Promise<MembershipRecord[]> {
    const rows = await this.prisma.membership.findMany({
      where: { userId },
      orderBy: { tenantId: 'asc' },
      select: { tenantId: true, role: true },
    })
    return rows.map((row) => ({ tenantId: row.tenantId, role: row.role }))
  }
}
