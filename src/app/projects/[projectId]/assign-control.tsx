'use client'

import { useEffect, useState } from 'react'

interface Member {
  userId: string
  role: string
  name: string
  isSelf: boolean
}

export function AssignControl({ projectId }: { projectId: string }) {
  const [members, setMembers] = useState<Member[]>([])
  const [userId, setUserId] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const r = await fetch('/api/members')
        const d = (await r.json()) as { ok: boolean; data?: { members: Member[] } }
        if (alive && d.ok && d.data) setMembers(d.data.members)
      } catch { /* ignore */ }
    })()
    return () => { alive = false }
  }, [])

  async function assign() {
    if (!userId) return
    setBusy(true)
    setMsg('')
    try {
      const r = await fetch(`/api/projects/${projectId}/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, note: note.trim() || undefined }),
      })
      const d = (await r.json()) as { ok: boolean; error?: { message: string } }
      if (!r.ok || !d.ok) throw new Error(d.error?.message ?? '指派失败')
      const who = members.find((m) => m.userId === userId)
      setMsg(`已提醒 ${who?.name ?? userId}`)
      setNote('')
      setUserId('')
    } catch (e) {
      setMsg(e instanceof Error ? e.message : '指派失败')
    } finally {
      setBusy(false)
      setTimeout(() => setMsg(''), 3000)
    }
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-sand-s2 px-3 py-2.5">
      <span className="text-[13px] text-ink-dim">指派 / 提醒成员：</span>
      <select value={userId} onChange={(e) => setUserId(e.target.value)} className="rounded-lg border border-line-strong bg-sand px-2.5 py-1.5 text-[13px] text-ink">
        <option value="">选择成员…</option>
        {members.map((m) => (
          <option key={m.userId} value={m.userId}>{m.name}（{m.role}）{m.isSelf ? ' · 我' : ''}</option>
        ))}
      </select>
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="备注(可选)"
        className="min-w-[160px] flex-1 rounded-lg border border-line-strong bg-sand px-2.5 py-1.5 text-[13px] text-ink"
      />
      <button
        type="button"
        onClick={assign}
        disabled={busy || !userId}
        className="rounded-full bg-brand px-4 py-1.5 text-[13px] font-semibold text-white transition hover:bg-brand-ink disabled:opacity-50"
      >
        {busy ? '提醒中…' : '发送提醒'}
      </button>
      {msg ? <span className="text-[12px] text-brand">{msg}</span> : null}
    </div>
  )
}
