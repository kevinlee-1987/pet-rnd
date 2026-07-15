'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

export function BoardCreateForm() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [message, setMessage] = useState('')

  async function submit() {
    setState('loading')
    setMessage('')
    try {
      const response = await fetch('/api/inspiration-boards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, note: note || undefined }),
      })
      const payload = (await response.json()) as { ok: boolean; error?: { message: string } }
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message ?? '灵感板创建失败')
      setName('')
      setNote('')
      setState('idle')
      router.refresh()
    } catch (error) {
      setState('error')
      setMessage(error instanceof Error ? error.message : '灵感板创建失败')
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-sand-surface p-6">
      <h2 className="text-lg font-semibold">新建灵感板</h2>
      <div className="mt-4 flex flex-col gap-3">
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="w-full rounded-xl border border-line bg-sand-s2 px-3 py-2 text-sm outline-none transition focus:border-brand"
          placeholder="灵感板名称，如「夏季宠物包方向」"
        />
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={2}
          className="w-full rounded-xl border border-line bg-sand-s2 px-3 py-2 text-sm outline-none transition focus:border-brand"
          placeholder="团队备注（可选）"
        />
        <button
          type="button"
          onClick={submit}
          disabled={state === 'loading' || !name.trim()}
          className="self-start rounded-full border border-brand/40 px-4 py-2 text-xs font-semibold text-brand transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-60"
        >
          {state === 'loading' ? '创建中...' : '创建灵感板'}
        </button>
        {message ? <p className="text-xs text-red-600">{message}</p> : null}
      </div>
    </div>
  )
}
