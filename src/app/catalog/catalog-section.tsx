'use client'

import { useMemo, useState } from 'react'
import { CatalogForm } from './catalog-form'

export interface CatalogItem {
  id: string
  code: string
  name: string
  category?: string
  unitCost?: string | null
  currency?: string | null
  rating?: string | null
}

interface Field {
  key: string
  label: string
  placeholder?: string
}

export function CatalogSection({
  title,
  items,
  cost,
  endpoint,
  fields,
}: {
  title: string
  items: CatalogItem[]
  cost?: boolean
  endpoint: string
  fields: Field[]
}) {
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return items
    return items.filter((i) => [i.code, i.name, i.category].filter(Boolean).join(' ').toLowerCase().includes(s))
  }, [items, q])

  return (
    <section className="flex flex-col rounded-2xl border border-line bg-sand-surface p-5 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">
          {title} <span className="text-sm font-normal text-ink-faint">· {items.length}</span>
        </h2>
        <button
          type="button"
          onClick={() => setAdding((a) => !a)}
          className={
            'rounded-full border px-3 py-1 text-xs font-medium transition ' +
            (adding ? 'border-brand bg-brand-soft text-brand' : 'border-line-strong text-ink-dim hover:border-brand hover:text-brand')
          }
        >
          {adding ? '收起' : '＋ 添加'}
        </button>
      </div>

      {adding ? <div className="mt-3"><CatalogForm endpoint={endpoint} fields={fields} /></div> : null}

      {items.length > 6 ? (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-line-strong bg-sand px-3 py-1.5">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5 text-ink-faint">
            <circle cx="11" cy="11" r="7" /><path d="m21 21-4-4" />
          </svg>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="按编号 / 名称 / 类别筛选…"
            className="w-full bg-transparent text-xs outline-none placeholder:text-ink-faint"
          />
          {q ? <button type="button" onClick={() => setQ('')} className="text-[11px] text-ink-faint hover:text-ink">清除</button> : null}
        </div>
      ) : null}

      <div className="mt-3 grid gap-1.5">
        {filtered.map((item) => (
          <div key={item.id} className="flex items-center justify-between gap-2 rounded-lg border border-line bg-sand-s2 px-3 py-2 text-sm">
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 rounded bg-sand-chip px-1.5 py-0.5 font-mono text-[11px] text-brand">{item.code}</span>
              <span className="truncate text-ink">{item.name}</span>
              {item.category ? <span className="shrink-0 rounded bg-sand-chip px-1.5 py-0.5 text-[11px] text-ink-dim">{item.category}</span> : null}
            </div>
            <div className="shrink-0 font-mono text-xs text-ink-dim">
              {cost ? (item.unitCost ? `${item.currency ?? ''} ${item.unitCost}` : '—') : item.rating ? `★ ${item.rating}` : '—'}
            </div>
          </div>
        ))}
        {items.length === 0 ? (
          <p className="py-2 text-xs text-ink-faint">暂无。点「＋ 添加」建第一条。</p>
        ) : filtered.length === 0 ? (
          <p className="py-2 text-xs text-ink-faint">没有匹配「{q}」的条目。</p>
        ) : null}
      </div>
    </section>
  )
}
