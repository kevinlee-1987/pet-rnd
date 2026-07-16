'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

interface Item {
  id: string
  type: string
  title: string
  body: string | null
  link: string | null
  read: boolean
  createdAt: string
}

function ago(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return '刚刚'
  if (s < 3600) return `${Math.floor(s / 60)} 分钟前`
  if (s < 86400) return `${Math.floor(s / 3600)} 小时前`
  return `${Math.floor(s / 86400)} 天前`
}

export function NotificationBell() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<Item[]>([])
  const [unread, setUnread] = useState(0)
  const boxRef = useRef<HTMLDivElement | null>(null)

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/notifications')
      const d = (await r.json()) as { ok: boolean; data?: { unread: number; notifications: Item[] } }
      if (d.ok && d.data) {
        setItems(d.data.notifications)
        setUnread(d.data.unread)
      }
    } catch { /* ignore */ }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
    const t = setInterval(() => void load(), 20000)
    return () => clearInterval(t)
  }, [load])

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  async function markAll() {
    await fetch('/api/notifications/read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ all: true }) })
    await load()
  }

  async function openItem(it: Item) {
    if (!it.read) {
      await fetch('/api/notifications/read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: [it.id] }) })
    }
    setOpen(false)
    if (it.link) router.push(it.link)
    else await load()
  }

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => { setOpen((v) => !v); if (!open) void load() }}
        aria-label="通知"
        className="relative grid h-9 w-9 place-items-center rounded-xl border border-line-strong bg-sand-surface text-ink-dim shadow-card transition hover:text-brand"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-[18px] w-[18px]">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {unread > 0 ? (
          <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#c5372c] px-1 text-[10px] font-bold text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 top-11 z-30 w-[340px] overflow-hidden rounded-2xl border border-line bg-sand-surface shadow-lift">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <span className="text-sm font-semibold">通知{unread > 0 ? ` · ${unread} 未读` : ''}</span>
            {unread > 0 ? <button type="button" onClick={markAll} className="text-[12px] text-brand hover:underline">全部已读</button> : null}
          </div>
          <div className="max-h-[380px] overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-4 py-8 text-center text-[13px] text-ink-faint">暂无通知</p>
            ) : items.map((it) => (
              <button
                key={it.id}
                type="button"
                onClick={() => openItem(it)}
                className={'flex w-full flex-col items-start gap-0.5 border-b border-line/60 px-4 py-2.5 text-left transition last:border-0 hover:bg-sand-s2 ' + (it.read ? '' : 'bg-brand-soft/40')}
              >
                <span className="flex w-full items-center gap-2">
                  {!it.read ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand" /> : null}
                  <span className="text-[13.5px] font-medium text-ink">{it.title}</span>
                </span>
                {it.body ? <span className="text-[12px] leading-4 text-ink-dim">{it.body}</span> : null}
                <span className="font-mono text-[10.5px] text-ink-faint">{ago(it.createdAt)}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
