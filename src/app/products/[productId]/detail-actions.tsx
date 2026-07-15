'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

export function DetailActions({ productId, snapshotId }: { productId: string; snapshotId: string | null }) {
  const router = useRouter()
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  async function save() {
    if (!snapshotId || saved) return
    setBusy(true)
    try {
      const res = await fetch('/api/inspirations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snapshotId }),
      })
      const payload = (await res.json()) as { ok: boolean }
      if (res.ok && payload.ok) setSaved(true)
    } finally {
      setBusy(false)
    }
  }

  async function analyze() {
    setBusy(true)
    setMsg('')
    try {
      const res = await fetch(`/api/products/${productId}`, { method: 'POST' })
      const payload = (await res.json()) as { ok: boolean; error?: { message: string } }
      if (!res.ok || !payload.ok) throw new Error(payload.error?.message ?? '解析入队失败')
      setMsg('已入队,稍后刷新查看解析结果')
    } catch (e) {
      setMsg(e instanceof Error ? e.message : '解析入队失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={save}
        disabled={busy || saved || !snapshotId}
        className={
          'rounded-[10px] px-4 py-2.5 text-[13px] font-semibold transition disabled:opacity-60 ' +
          (saved ? 'bg-brand-soft text-brand' : 'bg-brand text-white hover:bg-brand-ink')
        }
      >
        {saved ? '✓ 已收藏进灵感板' : '＋ 收藏进灵感板'}
      </button>
      <button
        type="button"
        onClick={analyze}
        disabled={busy}
        className="rounded-[10px] border border-line-strong bg-sand-surface px-4 py-2.5 text-[13px] text-ink transition hover:border-brand hover:text-brand disabled:opacity-60"
      >
        重新 AI 解析
      </button>
      <button
        type="button"
        onClick={() => router.refresh()}
        className="rounded-[10px] border border-line px-3 py-2.5 text-[13px] text-ink-dim hover:border-brand/40"
      >
        刷新
      </button>
      {msg ? <span className="text-[12px] text-brand">{msg}</span> : null}
    </div>
  )
}
