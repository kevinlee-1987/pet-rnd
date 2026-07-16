'use client'

import { useCallback, useEffect, useState } from 'react'

interface Comment {
  id: string
  author: string
  isSelf: boolean
  body: string
  createdAt: string
}

function fmt(iso: string): string {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getMonth() + 1}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export function CommentThread({ entityType, entityId }: { entityType: string; entityId: string }) {
  const [comments, setComments] = useState<Comment[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(false)

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/comments?entityType=${encodeURIComponent(entityType)}&entityId=${encodeURIComponent(entityId)}`)
      const d = (await r.json()) as { ok: boolean; data?: { comments: Comment[] } }
      if (d.ok && d.data) setComments(d.data.comments)
    } catch { /* ignore */ } finally {
      setLoaded(true)
    }
  }, [entityType, entityId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  async function post() {
    const value = text.trim()
    if (!value) return
    setBusy(true)
    try {
      const r = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entityType, entityId, body: value }),
      })
      if (r.ok) {
        setText('')
        await load()
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-sand-surface p-6 shadow-card">
      <h2 className="text-lg font-semibold">讨论 · {comments.length}</h2>

      <div className="mt-4 grid gap-3">
        {loaded && comments.length === 0 ? (
          <p className="text-[13px] text-ink-faint">还没有讨论。留下第一条评论,团队成员会在通知里看到进展。</p>
        ) : comments.map((c) => (
          <div key={c.id} className="flex gap-2.5">
            <span className={'mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-bold ' + (c.isSelf ? 'bg-brand text-white' : 'bg-sand-chip text-ink-dim')}>
              {c.author.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-baseline gap-2">
                <span className="text-[13px] font-semibold text-ink">{c.author}{c.isSelf ? '（我）' : ''}</span>
                <span className="font-mono text-[11px] text-ink-faint">{fmt(c.createdAt)}</span>
              </p>
              <p className="mt-0.5 whitespace-pre-wrap text-[13.5px] leading-5 text-ink-dim">{c.body}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 flex items-end gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') void post() }}
          rows={2}
          placeholder="写条评论…(⌘/Ctrl+Enter 发送)"
          className="min-h-[42px] flex-1 resize-y rounded-xl border border-line-strong bg-sand px-3 py-2 text-sm outline-none focus:border-brand"
        />
        <button
          type="button"
          onClick={post}
          disabled={busy || !text.trim()}
          className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-ink disabled:opacity-50"
        >
          {busy ? '发送中…' : '发送'}
        </button>
      </div>
    </div>
  )
}
