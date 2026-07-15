import { prisma } from '@/infrastructure/prisma/client'
import { PrismaAuditQuery } from '@/infrastructure/audit/prisma-audit-query'
import type { AuditLogFilter } from '@/infrastructure/audit/audit-query'
import { hasCapability } from '@/modules/identity/domain/capability'
import { tryGetPageAuthContext } from '../api/_shared/auth'
import { SignInNotice } from '../_shared/sign-in-notice'
import { AppShell } from '../_shell/app-shell'

export const dynamic = 'force-dynamic'

function str(v: string | string[] | undefined): string | undefined {
  const s = Array.isArray(v) ? v[0] : v
  return s && s.trim() ? s.trim() : undefined
}

function parseDate(raw: string | undefined): Date | undefined {
  if (!raw) return undefined
  const d = new Date(raw)
  return Number.isNaN(d.getTime()) ? undefined : d
}

function fmt(d: Date): string {
  // 稳定的本地化时间戳（YYYY-MM-DD HH:mm:ss）。
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const context = await tryGetPageAuthContext()
  if (!context) return <SignInNotice />

  if (!hasCapability(context.role, 'audit.read')) {
    return (
      <AppShell active="audit">
        <div className="px-4 py-6 md:px-7 md:py-8">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-sm text-amber-800">
            当前角色 <span className="font-mono">{context.role}</span> 无审计读取权限（需 <span className="font-mono">audit.read</span>，即 OWNER / ADMIN / IP_REVIEWER）。
          </div>
        </div>
      </AppShell>
    )
  }

  const sp = await searchParams
  const filter: AuditLogFilter = {
    action: str(sp.action),
    actorId: str(sp.actorId),
    entityType: str(sp.entityType),
    from: parseDate(str(sp.from)),
    to: parseDate(str(sp.to)),
    limit: 200,
  }

  const query = new PrismaAuditQuery(prisma)
  const [events, actions] = await Promise.all([
    query.list(context.tenantId, filter),
    query.distinctActions(context.tenantId),
  ])

  return (
    <AppShell active="audit">
      <div className="px-4 py-6 md:px-7 md:py-8">
        <div className="mb-6">
          <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-brand">Audit</p>
          <h1 className="mt-2 text-[clamp(24px,3.4vw,32px)] font-semibold tracking-tight">审计日志</h1>
          <p className="mt-2 max-w-[62ch] text-sm text-ink-dim">
            本租户所有写操作的不可变审计记录（按能力/租户隔离）。仅
            <span className="mx-1 font-mono text-brand">audit.read</span> 角色可见。
          </p>
        </div>

        <form method="get" className="mb-5 flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-sand-surface p-4 shadow-card">
          <label className="flex flex-col gap-1 text-xs text-ink-dim">
            动作类型
            <select name="action" defaultValue={filter.action ?? ''} className="min-w-[180px] rounded-lg border border-line-strong bg-sand px-3 py-2 text-sm text-ink">
              <option value="">全部</option>
              {actions.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-ink-dim">
            实体类型
            <input name="entityType" defaultValue={filter.entityType ?? ''} placeholder="如 ConceptVersion" className="w-[160px] rounded-lg border border-line-strong bg-sand px-3 py-2 text-sm text-ink" />
          </label>
          <label className="flex flex-col gap-1 text-xs text-ink-dim">
            操作人 ID
            <input name="actorId" defaultValue={filter.actorId ?? ''} placeholder="userId" className="w-[160px] rounded-lg border border-line-strong bg-sand px-3 py-2 text-sm text-ink" />
          </label>
          <label className="flex flex-col gap-1 text-xs text-ink-dim">
            起
            <input type="date" name="from" defaultValue={str(sp.from) ?? ''} className="rounded-lg border border-line-strong bg-sand px-3 py-2 text-sm text-ink" />
          </label>
          <label className="flex flex-col gap-1 text-xs text-ink-dim">
            止
            <input type="date" name="to" defaultValue={str(sp.to) ?? ''} className="rounded-lg border border-line-strong bg-sand px-3 py-2 text-sm text-ink" />
          </label>
          <button type="submit" className="rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white transition hover:bg-brand-ink">筛选</button>
          <a href="/audit" className="rounded-full border border-line-strong px-4 py-2 text-sm text-ink-dim hover:border-brand hover:text-brand">重置</a>
        </form>

        <p className="mb-3 text-xs text-ink-faint">共 {events.length} 条（上限 200，倒序）</p>

        <div className="overflow-x-auto rounded-2xl border border-line bg-sand-surface shadow-card">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-faint">
                <th className="px-4 py-3 font-medium">时间</th>
                <th className="px-4 py-3 font-medium">动作</th>
                <th className="px-4 py-3 font-medium">实体</th>
                <th className="px-4 py-3 font-medium">操作人</th>
                <th className="px-4 py-3 font-medium">元数据</th>
              </tr>
            </thead>
            <tbody>
              {events.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-12 text-center text-ink-faint">无匹配的审计记录</td></tr>
              ) : (
                events.map((e) => (
                  <tr key={e.id} className="border-b border-line/60 align-top last:border-0 hover:bg-sand-s2/40">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-ink-dim">{fmt(e.createdAt)}</td>
                    <td className="px-4 py-3"><span className="rounded-full bg-brand-soft px-2.5 py-0.5 font-mono text-[11.5px] text-brand">{e.action}</span></td>
                    <td className="px-4 py-3 text-[13px]"><span className="text-ink">{e.entityType}</span><span className="ml-1.5 font-mono text-[11px] text-ink-faint">{e.entityId}</span></td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11.5px] text-ink-dim">{e.actorId ?? '—'}</td>
                    <td className="px-4 py-3">
                      {e.metadata ? (
                        <code className="block max-w-[360px] overflow-x-auto whitespace-pre rounded bg-sand-s2 px-2 py-1 text-[11px] text-ink-dim">{JSON.stringify(e.metadata)}</code>
                      ) : <span className="text-ink-faint">—</span>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  )
}
