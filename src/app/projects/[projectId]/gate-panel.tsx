'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

export interface GateItem {
  label: string
  ok: boolean
  detail?: string
  toggle?: 'testsPassed' | 'ownershipComplete'
}

interface GatePanelProps {
  projectId: string
  items: GateItem[]
  allowed: boolean
  /** 未关闭的高风险等级(ORANGE/RED),用于醒目阻断提示。 */
  openHighRisks?: string[]
}

export function GatePanel({ projectId, items, allowed, openHighRisks = [] }: GatePanelProps) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)

  const passed = items.filter((i) => i.ok).length
  const redCount = openHighRisks.filter((l) => l === 'RED').length
  const orangeCount = openHighRisks.filter((l) => l === 'ORANGE').length
  const hasHighRisk = redCount + orangeCount > 0

  async function toggle(field: 'testsPassed' | 'ownershipComplete', next: boolean) {
    setBusy(true)
    setMessage('')
    setError(false)
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: next }),
      })
      const payload = (await res.json()) as { ok: boolean; error?: { message: string } }
      if (!res.ok || !payload.ok) throw new Error(payload.error?.message ?? '签核失败')
      router.refresh()
    } catch (e) {
      setError(true)
      setMessage(e instanceof Error ? e.message : '签核失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-sand-surface p-6 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">量产就绪门禁</h2>
        <span
          className={
            'rounded-full px-3 py-1 text-xs font-medium ' +
            (allowed ? 'bg-brand-soft text-brand' : 'bg-amber-100 text-amber-700')
          }
        >
          {allowed ? '✓ 门禁通过 · 可进入量产就绪' : `${passed}/${items.length} 项满足`}
        </span>
      </div>
      <p className="mt-1 text-xs leading-5 text-ink-faint">
        进入「量产就绪」需满足全部门禁。测试通过 / 权属完整由授权人签核;其余由各阶段数据自动判定。
      </p>

      {hasHighRisk ? (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 px-4 py-3" role="alert">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mt-0.5 h-5 w-5 shrink-0 text-red-600">
            <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4M12 17h.01" />
          </svg>
          <div className="text-[13px] leading-5 text-red-800">
            <p className="m-0 font-semibold">
              量产门禁已被高风险阻断:{redCount > 0 ? `${redCount} 项 RED` : ''}{redCount > 0 && orangeCount > 0 ? ' · ' : ''}{orangeCount > 0 ? `${orangeCount} 项 ORANGE` : ''} 未关闭
            </p>
            <p className="m-0 mt-0.5 text-red-700">
              只有把这些高风险处置到已接受(ACCEPTED)或已放行(CLEARED),才能进入量产就绪。请在下方
              <a href="#ip" className="mx-1 font-semibold underline">IP 风险面板</a>流转处置。
            </p>
          </div>
        </div>
      ) : null}

      <ul className="mt-4 grid gap-2">
        {items.map((item) => (
          <li key={item.label} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-sand-s2 px-3 py-2.5">
            <div className="flex items-center gap-2.5">
              <span
                className={
                  'grid h-5 w-5 place-items-center rounded-full text-[12px] font-bold ' +
                  (item.ok ? 'bg-brand text-white' : 'bg-amber-100 text-amber-700')
                }
              >
                {item.ok ? '✓' : '!'}
              </span>
              <span className={'text-sm ' + (item.ok ? 'text-ink' : 'text-ink-dim')}>{item.label}</span>
              {item.detail ? <span className="font-mono text-[11px] text-ink-faint">{item.detail}</span> : null}
            </div>
            {item.toggle ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => toggle(item.toggle!, !item.ok)}
                className={
                  'rounded-full border px-3 py-1 text-[11px] font-semibold transition disabled:opacity-60 ' +
                  (item.ok
                    ? 'border-line-strong text-ink-dim hover:border-amber-300 hover:text-amber-700'
                    : 'border-brand/40 text-brand hover:bg-brand-soft')
                }
              >
                {item.ok ? '撤销签核' : '确认'}
              </button>
            ) : null}
          </li>
        ))}
      </ul>

      {message ? <p className={error ? 'mt-2 text-xs text-red-600' : 'mt-2 text-xs text-brand'}>{message}</p> : null}
    </div>
  )
}
