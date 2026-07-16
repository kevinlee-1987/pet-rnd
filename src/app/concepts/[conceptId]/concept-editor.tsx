'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

interface ConceptEditorProps {
  conceptId: string
  currentStatus: string
  canFastApprove: boolean
  isApproved: boolean
  allowedTransitions: { value: string; label: string }[]
}

export function ConceptEditor({ conceptId, currentStatus, canFastApprove, isApproved, allowedTransitions }: ConceptEditorProps) {
  const router = useRouter()
  const [summary, setSummary] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)

  async function call(url: string, method: string, body: Record<string, unknown>, successText: string) {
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
      setMessage(successText)
      setSummary('')
      router.refresh()
    } catch (err) {
      setError(true)
      setMessage(err instanceof Error ? err.message : '操作失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="rounded-2xl border border-line bg-sand-surface p-5">
        <h2 className="text-sm font-semibold text-ink">推进概念</h2>
        <p className="mt-1 text-xs text-ink-faint">当前：{currentStatus}</p>

        {canFastApprove ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => call(`/api/concepts/${conceptId}`, 'PATCH', { fastTo: 'APPROVED' }, '已批准 · 可以转项目了')}
            className="mt-3 w-full rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-ink disabled:opacity-60"
          >
            {busy ? '推进中…' : '✓ 一键批准（直接推进到已批准）'}
          </button>
        ) : null}

        {isApproved ? (
          <Link href={`/projects?conceptId=${conceptId}`} className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-ink">
            下一步：转为开发项目 →
          </Link>
        ) : null}

        {allowedTransitions.length > 0 ? (
          <details className="mt-3">
            <summary className="cursor-pointer text-xs text-ink-faint hover:text-ink">更多流转（逐步 / 驳回）</summary>
            <div className="mt-2 flex flex-wrap gap-2">
              {allowedTransitions.map((transition) => (
                <button
                  key={transition.value}
                  type="button"
                  disabled={busy}
                  onClick={() => call(`/api/concepts/${conceptId}`, 'PATCH', { status: transition.value }, `已流转到 ${transition.label}`)}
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
        <h2 className="text-sm font-semibold text-ink">新增版本</h2>
        <textarea
          value={summary}
          onChange={(event) => setSummary(event.target.value)}
          rows={2}
          className="mt-3 w-full rounded-xl border border-line bg-sand-s2 px-3 py-2 text-sm outline-none transition focus:border-brand"
          placeholder="新版本说明：迭代了什么"
        />
        <button
          type="button"
          disabled={busy || !summary.trim()}
          onClick={() =>
            call(`/api/concepts/${conceptId}/versions`, 'POST', { summary: summary.trim() }, '已新增版本')
          }
          className="mt-2 rounded-full border border-brand/40 px-4 py-2 text-xs font-semibold text-brand transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-60"
        >
          新增版本
        </button>
      </div>

      {message ? (
        <p className={error ? 'text-xs text-red-600' : 'text-xs text-brand'}>{message}</p>
      ) : null}
    </div>
  )
}
