'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { allowedRiskTransitions, riskNextStep, type RiskStatus } from '@/modules/intellectual-property/domain/ip-risk'
import { Collapsible } from '../../_shared/collapsible'

interface Risk {
  id: string
  category: string
  jurisdictions: string[]
  description: string
  severity: number
  likelihood: number
  score: number
  level: string
  status: RiskStatus
}

interface Clearance {
  id: string
  jurisdictions: string[]
  conclusion: string
  reviewedAt: string
}

interface IPPanelProps {
  projectId: string
  risks: Risk[]
  clearances: Clearance[]
}

const statusLabels: Record<string, string> = {
  OPEN: '待处理',
  MITIGATING: '规避中',
  LEGAL_REVIEW: '法务复核',
  ACCEPTED: '已接受',
  CLEARED: '已澄清',
  BLOCKED: '已阻断',
}

function levelClass(level: string): string {
  if (level === 'RED') return 'bg-red-100 text-red-700'
  if (level === 'ORANGE') return 'bg-orange-100 text-orange-700'
  if (level === 'YELLOW') return 'bg-amber-100 text-amber-700'
  return 'bg-brand-soft text-brand'
}

function isResolved(status: string): boolean {
  return status === 'ACCEPTED' || status === 'CLEARED'
}

export function IPPanel({ projectId, risks, clearances }: IPPanelProps) {
  const router = useRouter()
  const [risk, setRisk] = useState<Record<string, string>>({ severity: '3', likelihood: '3' })
  const [clearance, setClearance] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)

  const openBlocking = risks.filter((r) => !isResolved(r.status) && (r.level === 'ORANGE' || r.level === 'RED'))

  async function call(url: string, method: string, body: unknown, done: string) {
    setBusy(true)
    setMessage('')
    setError(false)
    try {
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const payload = (await response.json()) as { ok: boolean; error?: { message: string } }
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message ?? '操作失败')
      setMessage(done)
      router.refresh()
    } catch (err) {
      setError(true)
      setMessage(err instanceof Error ? err.message : '操作失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-sand-surface p-6">
      <h2 className="text-lg font-semibold">知识产权风险与放行</h2>
      <p className="mt-1 text-xs leading-5 text-ink-faint">
        风险等级 = 严重度(1–5) × 可能性(1–5)。ORANGE 阻断打样或量产，RED 阻断所有对外资料与量产放行；解除需授权人工复核。
        系统不显示「保证不侵权」。
      </p>

      {openBlocking.length > 0 ? (
        <div className="mt-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700">
          存在 {openBlocking.length} 项未关闭的 ORANGE/RED 风险，将阻断量产就绪门禁。
        </div>
      ) : null}
      {message ? (
        <p className={error ? 'mt-2 text-xs text-red-600' : 'mt-2 text-xs text-brand'}>{message}</p>
      ) : null}

      {/* 风险评估 */}
      <div className="mt-4">
       <Collapsible title={risks.length === 0 ? '＋ 评估 IP 风险' : '＋ 新风险'} defaultOpen={risks.length === 0}>
        <div className="flex flex-wrap items-end gap-2">
        <input value={risk.category ?? ''} onChange={(e) => setRisk((p) => ({ ...p, category: e.target.value }))} placeholder="类别 外观/商标…" className="w-28 rounded-lg border border-line bg-sand px-2 py-1.5 text-xs outline-none focus:border-brand" />
        <input value={risk.jurisdictions ?? ''} onChange={(e) => setRisk((p) => ({ ...p, jurisdictions: e.target.value }))} placeholder="辖区 CN,US" className="w-24 rounded-lg border border-line bg-sand-s2 px-2 py-1.5 text-xs outline-none focus:border-brand" />
        <input value={risk.description ?? ''} onChange={(e) => setRisk((p) => ({ ...p, description: e.target.value }))} placeholder="风险描述" className="min-w-[160px] flex-1 rounded-lg border border-line bg-sand-s2 px-2 py-1.5 text-xs outline-none focus:border-brand" />
        <select value={risk.severity ?? '3'} onChange={(e) => setRisk((p) => ({ ...p, severity: e.target.value }))} className="rounded-lg border border-line bg-sand-s2 px-2 py-1.5 text-xs outline-none focus:border-brand" title="严重度">
          {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>严重度 {n}</option>)}
        </select>
        <select value={risk.likelihood ?? '3'} onChange={(e) => setRisk((p) => ({ ...p, likelihood: e.target.value }))} className="rounded-lg border border-line bg-sand-s2 px-2 py-1.5 text-xs outline-none focus:border-brand" title="可能性">
          {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>可能性 {n}</option>)}
        </select>
        <button
          type="button"
          disabled={busy || !risk.category?.trim() || !risk.description?.trim()}
          onClick={() => call(`/api/projects/${projectId}/ip-risks`, 'POST', {
            category: risk.category,
            description: risk.description,
            severity: Number(risk.severity),
            likelihood: Number(risk.likelihood),
            jurisdictions: (risk.jurisdictions ?? '').split(',').map((s) => s.trim()).filter(Boolean),
          }, '已评估风险')}
          className="rounded-full border border-brand/40 px-3 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand-soft disabled:opacity-60"
        >
          评估风险
        </button>
        </div>
       </Collapsible>
      </div>

      <div className="mt-4 grid gap-2">
        {risks.map((r) => (
          <div key={r.id} className="rounded-xl border border-line bg-sand-s2 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] ${levelClass(r.level)}`}>{r.level}</span>
                <span className="text-sm">{r.category}</span>
                <span className="text-[11px] text-ink-faint">score {r.score} ({r.severity}×{r.likelihood}) · {statusLabels[r.status] ?? r.status}{r.jurisdictions.length ? ` · ${r.jurisdictions.join('/')}` : ''}</span>
              </div>
            </div>
            <p className="mt-1 text-xs text-ink-dim">{r.description}</p>
            {(() => {
              const next = riskNextStep(r.status)
              const others = allowedRiskTransitions(r.status).filter((t) => t !== next)
              return (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {next ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => call(`/api/ip-risks/${r.id}`, 'PATCH', { status: next }, `已推进到 ${statusLabels[next] ?? next}`)}
                      className="rounded-full bg-brand px-3.5 py-1 text-[11px] font-semibold text-white transition hover:bg-brand-ink disabled:opacity-60"
                    >
                      推进下一步：{statusLabels[next] ?? next} →
                    </button>
                  ) : null}
                  {others.map((t) => (
                    <button
                      key={t}
                      type="button"
                      disabled={busy}
                      onClick={() => call(`/api/ip-risks/${r.id}`, 'PATCH', { status: t }, `已流转到 ${statusLabels[t] ?? t}`)}
                      className="rounded-full border border-line-strong px-2.5 py-0.5 text-[11px] text-ink-dim transition hover:border-brand hover:text-brand disabled:opacity-60"
                    >
                      {statusLabels[t] ?? t}
                    </button>
                  ))}
                </div>
              )
            })()}
          </div>
        ))}
        {risks.length === 0 ? <p className="text-xs text-ink-faint">暂无风险事项。</p> : null}
      </div>

      {/* 放行 */}
      <div className="mt-6 border-t border-line pt-4">
        <h3 className="text-sm font-semibold text-ink">知识产权放行</h3>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <input value={clearance.jurisdictions ?? ''} onChange={(e) => setClearance((p) => ({ ...p, jurisdictions: e.target.value }))} placeholder="辖区 CN,US" className="w-24 rounded-lg border border-line bg-sand-s2 px-2 py-1.5 text-xs outline-none focus:border-brand" />
          <input value={clearance.conclusion ?? ''} onChange={(e) => setClearance((p) => ({ ...p, conclusion: e.target.value }))} placeholder="放行结论（含评估范围/日期/免责）" className="min-w-[220px] flex-1 rounded-lg border border-line bg-sand-s2 px-2 py-1.5 text-xs outline-none focus:border-brand" />
          <button
            type="button"
            disabled={busy || !clearance.conclusion?.trim()}
            onClick={() => call(`/api/projects/${projectId}/ip-clearances`, 'POST', {
              conclusion: clearance.conclusion,
              jurisdictions: (clearance.jurisdictions ?? '').split(',').map((s) => s.trim()).filter(Boolean),
            }, '已记录放行')}
            className="rounded-full border border-brand/40 px-3 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand-soft disabled:opacity-60"
          >
            记录放行
          </button>
        </div>
        <div className="mt-3 grid gap-2">
          {clearances.map((c) => (
            <div key={c.id} className="rounded-lg border border-line bg-sand-s2 px-3 py-2 text-xs text-ink-dim">
              <span className="text-brand">{c.jurisdictions.join('/') || '—'}</span> · {c.conclusion}
              <span className="ml-2 text-ink-faint">{c.reviewedAt.slice(0, 10)}</span>
            </div>
          ))}
          {clearances.length === 0 ? <p className="text-xs text-ink-faint">暂无放行记录。</p> : null}
        </div>
      </div>
    </div>
  )
}
