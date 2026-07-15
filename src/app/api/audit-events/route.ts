import { prisma } from '@/infrastructure/prisma/client'
import { PrismaAuditQuery } from '@/infrastructure/audit/prisma-audit-query'
import type { AuditLogFilter } from '@/infrastructure/audit/audit-query'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import { failFromError, getServerAuthContext } from '../_shared/auth'
import { ok } from '../_shared/json'

export const dynamic = 'force-dynamic'

function parseDate(raw: string | null): Date | undefined {
  if (!raw) return undefined
  const d = new Date(raw)
  return Number.isNaN(d.getTime()) ? undefined : d
}

/** 审计日志查询。仅 audit.read 能力（OWNER/ADMIN/IP_REVIEWER）可读，一律 tenantId 作用域。 */
export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    assertAuthorized(context, 'audit.read')

    const params = new URL(request.url).searchParams
    const filter: AuditLogFilter = {
      action: params.get('action')?.trim() || undefined,
      actorId: params.get('actorId')?.trim() || undefined,
      entityType: params.get('entityType')?.trim() || undefined,
      from: parseDate(params.get('from')),
      to: parseDate(params.get('to')),
      limit: params.get('limit') ? Number.parseInt(params.get('limit')!, 10) : undefined,
    }

    const query = new PrismaAuditQuery(prisma)
    const [events, actions] = await Promise.all([
      query.list(context.tenantId, filter),
      query.distinctActions(context.tenantId),
    ])

    return ok({
      actions,
      events: events.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })),
    })
  } catch (error) {
    return failFromError(error, 'AUDIT_READ_FAILED', '审计日志读取失败')
  }
}
