'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

interface ProjectStatusEditorProps {
  projectId: string
  currentStatus: string
  allowedTransitions: { value: string; label: string }[]
  gateAllowed?: boolean
  gateBlocking?: number
}

export function ProjectStatusEditor({
  projectId,
  currentStatus,
  allowedTransitions,
  gateAllowed,
  gateBlocking,
}: ProjectStatusEditorProps) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)

  async function transition(status: string, label: string) {
    setBusy(true)
    setMessage('')
    setError(false)
    try {
      const response = await fetch(`/api/projects/${projectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const payload = (await response.json()) as { ok: boolean; error?: { message: string } }
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message ?? '流转失败')
      setMessage(`已流转到 ${label}`)
      router.refresh()
    } catch (err) {
      setError(true)
      setMessage(err instanceof Error ? err.message : '流转失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-sand-surface p-5">
      <h2 className="text-sm font-semibold text-ink">状态流转</h2>
      <p className="mt-1 text-xs text-ink-faint">当前：{currentStatus}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {allowedTransitions.map((item) => {
          const gated = item.value === 'PRODUCTION_READY' && gateAllowed === false
          return (
            <button
              key={item.value}
              type="button"
              disabled={busy || gated}
              title={gated ? `量产就绪门禁未通过（${gateBlocking ?? 0} 项未满足）` : undefined}
              onClick={() => transition(item.value, item.label)}
              className={
                'rounded-full border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ' +
                (gated ? 'border-line text-ink-faint' : 'border-brand/40 text-brand hover:bg-brand-soft')
              }
            >
              → {item.label}{gated ? ' 🔒' : ''}
            </button>
          )
        })}
        {allowedTransitions.length === 0 ? (
          <p className="text-xs text-ink-faint">终态，无可用流转。</p>
        ) : null}
        {allowedTransitions.some((t) => t.value === 'PRODUCTION_READY') && gateAllowed === false ? (
          <span className="text-[11px] text-amber-700">量产就绪门禁 {gateBlocking ?? 0} 项未满足,见下方门禁面板</span>
        ) : null}
      </div>
      {message ? (
        <p className={error ? 'mt-2 text-xs text-red-600' : 'mt-2 text-xs text-brand'}>{message}</p>
      ) : null}
    </div>
  )
}
