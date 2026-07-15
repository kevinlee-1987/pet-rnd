'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

interface BoardItem {
  inspirationId: string
  title: string
  sourceUrl: string | null
  brandName: string | null
}

interface Option {
  id: string
  title: string
}

interface BoardItemsEditorProps {
  boardId: string
  items: BoardItem[]
  available: Option[]
}

export function BoardItemsEditor({ boardId, items, available }: BoardItemsEditorProps) {
  const router = useRouter()
  const [selected, setSelected] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function mutate(method: 'POST' | 'DELETE', inspirationId: string) {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch(`/api/inspiration-boards/${boardId}/items`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inspirationId }),
      })
      const payload = (await response.json()) as { ok: boolean; error?: { message: string } }
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message ?? '操作失败')
      setSelected('')
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '操作失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-line bg-sand-surface p-5">
        <h2 className="text-sm font-semibold text-ink">加入灵感</h2>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <select
            value={selected}
            onChange={(event) => setSelected(event.target.value)}
            className="w-full rounded-xl border border-line bg-sand-s2 px-3 py-2 text-sm outline-none transition focus:border-brand"
          >
            <option value="">选择一个灵感…</option>
            {available.map((option) => (
              <option key={option.id} value={option.id}>
                {option.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => selected && mutate('POST', selected)}
            disabled={busy || !selected}
            className="rounded-full border border-brand/40 px-4 py-2 text-xs font-semibold text-brand transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-60"
          >
            加入
          </button>
        </div>
        {available.length === 0 ? (
          <p className="mt-2 text-xs text-ink-faint">没有可加入的灵感，先去收藏更多灵感。</p>
        ) : null}
        {message ? <p className="mt-2 text-xs text-red-600">{message}</p> : null}
      </div>

      <div className="grid gap-3">
        {items.map((item) => (
          <div
            key={item.inspirationId}
            className="flex items-start justify-between gap-4 rounded-2xl border border-line bg-sand-surface p-5"
          >
            <div>
              <h3 className="font-medium">{item.title}</h3>
              {item.brandName ? (
                <p className="mt-1 text-xs uppercase tracking-wide text-ink-faint">{item.brandName}</p>
              ) : null}
              {item.sourceUrl ? (
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 block break-all font-mono text-xs text-brand hover:text-brand"
                >
                  {item.sourceUrl}
                </a>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => mutate('DELETE', item.inspirationId)}
              disabled={busy}
              className="rounded-full border border-red-300 px-3 py-1.5 text-xs text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
            >
              移出
            </button>
          </div>
        ))}

        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line p-8 text-center text-ink-dim">
            这个灵感板还没有灵感。用上面的选择器加入。
          </div>
        ) : null}
      </div>
    </div>
  )
}
