'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

interface OpportunityEditorProps {
  opportunityId: string
  currentStatus: string
  canFastApprove: boolean
  isApproved: boolean
  currentScore: number | null
  allowedTransitions: { value: string; label: string }[]
}

export function OpportunityEditor({
  opportunityId,
  currentStatus,
  canFastApprove,
  isApproved,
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
        <h2 className="text-sm font-semibold text-ink">推进机会</h2>
        <p className="mt-1 text-xs text-ink-faint">当前：{currentStatus}</p>

        {/* 主操作:一键批准(沿 happy-path 连跳,免逐态点击) */}
        {canFastApprove ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => patch({ fastTo: 'APPROVED' }, '已批准 · 可以建概念了')}
            className="mt-3 w-full rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-ink disabled:opacity-60"
          >
            {busy ? '推进中…' : '✓ 一键批准（直接推进到已批准）'}
          </button>
        ) : null}

        {/* 已批准:直接引导下一步建概念 */}
        {isApproved ? (
          <Link href={`/concepts?opportunityId=${opportunityId}`} className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-ink">
            下一步：从此机会建概念 →
          </Link>
        ) : null}

        {/* 次要:逐态流转 / 驳回 / 搁置 */}
        {allowedTransitions.length > 0 ? (
          <details className="mt-3">
            <summary className="cursor-pointer text-xs text-ink-faint hover:text-ink">更多流转（逐步 / 驳回 / 搁置）</summary>
            <div className="mt-2 flex flex-wrap gap-2">
              {allowedTransitions.map((transition) => (
                <button
                  key={transition.value}
                  type="button"
                  disabled={busy}
                  onClick={() => patch({ status: transition.value }, `已流转到 ${transition.label}`)}
                  className="rounded-full border border-line-strong px-3 py-1.5 text-xs font-medium text-ink-dim transition hover:border-brand hover:text-brand disabled:opacity-60"
                >
                  → {transition.label}
                </button>
              ))}
            </div>
          </details>
        ) : (
          <p className="mt-3 text-xs text-ink-faint">终态，无可用流转。</p>
        )}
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
