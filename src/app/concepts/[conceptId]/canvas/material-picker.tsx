'use client'

import { useEffect, useState } from 'react'

export interface RefItem {
  imageUrl: string
  title: string
  sourceId: string
}

type Tab = 'library' | 'inspirations'

interface ApiProduct {
  id: string
  title: string
  imageUrl: string | null
}
interface ApiInspiration {
  id: string
  title: string
  imageUrl: string | null
}

/** 缩略图省流量：Shopify CDN 图按需缩放。 */
function sized(url: string): string {
  if (!url.includes('cdn.shopify.com')) return url
  return url.includes('?') ? `${url}&width=200` : `${url}?width=200`
}

export function MaterialPicker({
  open,
  onClose,
  onAdd,
}: {
  open: boolean
  onClose: () => void
  onAdd: (item: RefItem) => void
}) {
  const [tab, setTab] = useState<Tab>('library')
  const [library, setLibrary] = useState<RefItem[] | null>(null)
  const [inspirations, setInspirations] = useState<RefItem[] | null>(null)
  const [q, setQ] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    const need = tab === 'library' ? library === null : inspirations === null
    if (!need) return
    let cancelled = false
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true)
    ;(async () => {
      try {
        if (tab === 'library') {
          const res = await fetch('/api/products?limit=60')
          const data = (await res.json()) as { data?: { products?: ApiProduct[] } }
          const items = (data.data?.products ?? [])
            .filter((p) => p.imageUrl)
            .map((p) => ({ imageUrl: p.imageUrl as string, title: p.title, sourceId: p.id }))
          if (!cancelled) setLibrary(items)
        } else {
          const res = await fetch('/api/inspirations')
          const data = (await res.json()) as { data?: { inspirations?: ApiInspiration[] } }
          const items = (data.data?.inspirations ?? [])
            .filter((p) => p.imageUrl)
            .map((p) => ({ imageUrl: p.imageUrl as string, title: p.title, sourceId: p.id }))
          if (!cancelled) setInspirations(items)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open, tab, library, inspirations])

  if (!open) return null

  const items = (tab === 'library' ? library : inspirations) ?? []
  const filtered = q ? items.filter((i) => i.title?.toLowerCase().includes(q.toLowerCase())) : items

  return (
    <div className="absolute left-0 top-0 z-10 flex h-full w-72 flex-col border-r border-line bg-sand-surface shadow-lift">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
        <div className="flex gap-1">
          {(['library', 'inspirations'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={
                'rounded-full px-3 py-1 text-xs font-medium transition ' +
                (tab === t ? 'bg-brand-soft text-brand' : 'text-ink-dim hover:text-ink')
              }
            >
              {t === 'library' ? '产品库' : '灵感板'}
            </button>
          ))}
        </div>
        <button type="button" onClick={onClose} className="ml-auto text-ink-faint hover:text-ink" aria-label="关闭">
          ✕
        </button>
      </div>

      <div className="border-b border-line px-3 py-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="按标题筛选…"
          className="w-full rounded-lg border border-line bg-sand-s2 px-2.5 py-1.5 text-xs outline-none transition focus:border-brand"
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {loading ? (
          <p className="py-8 text-center text-xs text-ink-faint">加载中…</p>
        ) : filtered.length === 0 ? (
          <p className="py-8 text-center text-xs text-ink-faint">
            {tab === 'inspirations' ? '灵感板还没有收藏。' : '没有可用素材。'}
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {filtered.map((item) => (
              <button
                key={item.sourceId}
                type="button"
                onClick={() => onAdd(item)}
                title={`加入画布：${item.title}`}
                className="group overflow-hidden rounded-lg border border-line bg-sand-s2 text-left transition hover:border-brand hover:shadow-card"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={sized(item.imageUrl)} alt={item.title} loading="lazy" className="aspect-square w-full object-cover" />
                <p className="truncate px-1.5 py-1 text-[10px] text-ink-dim group-hover:text-brand">{item.title}</p>
              </button>
            ))}
          </div>
        )}
      </div>

      <p className="border-t border-line px-3 py-2 text-[10px] text-ink-faint">点缩略图即加入画布中央 · 可再拖动/连线</p>
    </div>
  )
}
