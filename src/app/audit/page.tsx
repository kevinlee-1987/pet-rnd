import { prisma } from '@/infrastructure/prisma/client'
import { PrismaAuditQuery } from '@/infrastructure/audit/prisma-audit-query'
import { PrismaAiCallLogQuery } from '@/infrastructure/ai/prisma-ai-call-log-query'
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
  const [events, actions, aiUsage] = await Promise.all([
    query.list(context.tenantId, filter),
    query.distinctActions(context.tenantId),
    new PrismaAiCallLogQuery(prisma).summarize(context.tenantId, 30),
  ])

  return (
    <AppShell active="audit">
      <div className="px-4 py-6 md:px-7 md:py-8">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-brand">Audit</p>
            <h1 className="mt-2 text-[clamp(24px,3.4vw,32px)] font-semibold tracking-tight">审计日志</h1>
            <p className="mt-2 max-w-[62ch] text-sm text-ink-dim">
              本租户所有写操作的不可变审计记录（按能力/租户隔离）。仅
              <span className="mx-1 font-mono text-brand">audit.read</span> 角色可见。
            </p>
          </div>
          <a
            href={`/api/audit-events/export${(() => {
              const p = new URLSearchParams()
              if (filter.action) p.set('action', filter.action)
              if (filter.actorId) p.set('actorId', filter.actorId)
              if (filter.entityType) p.set('entityType', filter.entityType)
              if (str(sp.from)) p.set('from', str(sp.from)!)
              if (str(sp.to)) p.set('to', str(sp.to)!)
              const s = p.toString()
              return s ? '?' + s : ''
            })()}`}
            className="shrink-0 rounded-full border border-line-strong px-4 py-2 text-sm text-ink-dim transition hover:border-brand hover:text-brand"
          >
            ↓ 导出 CSV
          </a>
        </div>

        {/* AI 调用与成本看板(近 30 天) */}
        <section className="mb-6 rounded-2xl border border-line bg-sand-surface p-5 shadow-card">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold">AI 调用与成本 · 近 {aiUsage.windowDays} 天</h2>
            <span className="font-mono text-[11px] text-ink-faint">数据来自 AiCallLog</span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-line bg-sand-s2 px-4 py-3">
              <p className="text-[11px] text-ink-faint">总调用</p>
              <p className="mt-0.5 text-xl font-semibold text-ink">{aiUsage.totalCalls}</p>
            </div>
            <div className="rounded-xl border border-line bg-sand-s2 px-4 py-3">
              <p className="text-[11px] text-ink-faint">估算成本</p>
              <p className="mt-0.5 text-xl font-semibold text-ink">{aiUsage.currency} {aiUsage.totalCost.toFixed(4)}</p>
            </div>
            <div className="rounded-xl border border-line bg-sand-s2 px-4 py-3">
              <p className="text-[11px] text-ink-faint">能力数</p>
              <p className="mt-0.5 text-xl font-semibold text-ink">{aiUsage.byCapability.length}</p>
            </div>
            <div className="rounded-xl border border-line bg-sand-s2 px-4 py-3">
              <p className="text-[11px] text-ink-faint">厂商数</p>
              <p className="mt-0.5 text-xl font-semibold text-ink">{aiUsage.byProvider.length}</p>
            </div>
          </div>
          {aiUsage.totalCalls > 0 ? (
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {[
                { title: '按能力', rows: aiUsage.byCapability },
                { title: '按厂商', rows: aiUsage.byProvider },
                { title: '按模型 (Top 8)', rows: aiUsage.byModel },
              ].map((g) => (
                <div key={g.title}>
                  <p className="mb-1.5 font-mono text-[11px] uppercase tracking-wide text-ink-faint">{g.title}</p>
                  <ul className="grid gap-1">
                    {g.rows.map((r) => (
                      <li key={r.key} className="flex items-center justify-between gap-2 rounded-lg bg-sand-s2 px-2.5 py-1.5 text-[12.5px]">
                        <span className="truncate font-mono text-ink-dim">{r.key}</span>
                        <span className="shrink-0 text-ink-faint">{r.calls} 次{r.cost > 0 ? ` · ${r.cost.toFixed(4)}` : ''}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-[13px] text-ink-faint">近 {aiUsage.windowDays} 天暂无 AI 调用记录（触发视觉解析/概念生图/3D 后自动累计）。</p>
          )}
        </section>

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
