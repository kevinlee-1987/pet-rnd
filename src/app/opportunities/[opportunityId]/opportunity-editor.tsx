'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

interface OpportunityEditorProps {
  opportunityId: string
  currentStatus: string
  currentScore: number | null
  allowedTransitions: { value: string; label: string }[]
}

export function OpportunityEditor({
  opportunityId,
  currentStatus,
  currentScore,
  allowedTransitions,
}: OpportunityEditorProps) {
  const router = useRouter()
  const [score, setScore] = useState<string>(currentScore === null ? '' : String(currentScore))
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)

  async function patch(body: Record<string, unknown>, successText: string) {
    setBusy(true)
    setMessage('')
    setError(false)
    try {
      const response = await fetch(`/api/opportunities/${opportunityId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const payload = (await response.json()) as { ok: boolean; error?: { message: string } }
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message ?? '更新失败')
      setMessage(successText)
      router.refresh()
    } catch (err) {
      setError(true)
      setMessage(err instanceof Error ? err.message : '更新失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="rounded-2xl border border-line bg-sand-surface p-5">
        <h2 className="text-sm font-semibold text-ink">状态流转</h2>
        <p className="mt-1 text-xs text-ink-faint">当前：{currentStatus}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {allowedTransitions.map((transition) => (
            <button
              key={transition.value}
              type="button"
              disabled={busy}
              onClick={() => patch({ status: transition.value }, `已流转到 ${transition.label}`)}
              className="rounded-full border border-brand/40 px-3 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-60"
            >
              → {transition.label}
            </button>
          ))}
          {allowedTransitions.length === 0 ? (
            <p className="text-xs text-ink-faint">终态，无可用流转。</p>
          ) : null}
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-sand-surface p-5">
        <h2 className="text-sm font-semibold text-ink">评分（0–100）</h2>
        <div className="mt-3 flex items-center gap-2">
          <input
            type="number"
            min={0}
            max={100}
            value={score}
            onChange={(event) => setScore(event.target.value)}
            className="w-28 rounded-xl border border-line bg-sand-s2 px-3 py-2 text-sm outline-none transition focus:border-brand"
          />
          <button
            type="button"
            disabled={busy || score === ''}
            onClick={() => patch({ score: Number(score) }, '评分已保存')}
            className="rounded-full border border-brand/40 px-4 py-2 text-xs font-semibold text-brand transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-60"
          >
            保存评分
          </button>
        </div>
      </div>

      {message ? (
        <p className={error ? 'text-xs text-red-600' : 'text-xs text-brand'}>{message}</p>
      ) : null}
    </div>
  )
}
