import { prisma } from '@/infrastructure/prisma/client'
import { PrismaAuditQuery } from '@/infrastructure/audit/prisma-audit-query'
import type { AuditLogEntry, AuditLogFilter } from '@/infrastructure/audit/audit-query'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import { failFromError, getServerAuthContext } from '../../_shared/auth'
import { csvResponse, toCsv, type CsvColumn } from '../../_shared/csv'

export const dynamic = 'force-dynamic'

function parseDate(raw: string | null): Date | undefined {
  if (!raw) return undefined
  const d = new Date(raw)
  return Number.isNaN(d.getTime()) ? undefined : d
}

const COLUMNS: ReadonlyArray<CsvColumn<AuditLogEntry>> = [
  { header: '时间', value: (e) => e.createdAt.toISOString() },
  { header: '动作', value: (e) => e.action },
  { header: '实体类型', value: (e) => e.entityType },
  { header: '实体ID', value: (e) => e.entityId },
  { header: '操作人', value: (e) => e.actorId ?? '' },
  { header: '元数据', value: (e) => (e.metadata ? JSON.stringify(e.metadata) : '') },
]

/** 导出当前筛选下的审计日志为 CSV(上限 500)。需 audit.read。 */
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
      limit: 500,
    }
    const events = await new PrismaAuditQuery(prisma).list(context.tenantId, filter)
    const csv = toCsv(events, COLUMNS)
    return csvResponse(`audit-${new Date().toISOString().slice(0, 10)}.csv`, csv)
  } catch (error) {
    return failFromError(error, 'AUDIT_EXPORT_FAILED', '审计导出失败')
  }
}
