'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'

export interface FacetItem {
  value: string
  count: number
  href: string
  active: boolean
}

/** 单个筛选维度:默认只显示 Top N,可展开全部/收起;有搜索框(值多时)。 */
export function FacetGroup({ title, items, initial = 8 }: { title: string; items: FacetItem[]; initial?: number }) {
  const [expanded, setExpanded] = useState(false)
  const [q, setQ] = useState('')

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    return term ? items.filter((i) => i.value.toLowerCase().includes(term)) : items
  }, [items, q])

  const showSearch = items.length > 12
  const shown = expanded || q ? filtered : filtered.slice(0, initial)
  const hiddenCount = filtered.length - shown.length

  return (
    <div className="border-b border-line py-3">
      <div className="mb-2 flex items-center justify-between">
        <h4 className="font-mono text-[12px] uppercase tracking-wide text-ink-dim">{title}</h4>
        <span className="font-mono text-[10.5px] text-ink-faint">{items.length}</span>
      </div>

      {showSearch ? (
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`筛 ${title}…`}
          className="mb-1.5 w-full rounded-md border border-line-strong bg-sand px-2 py-1 text-[12px] outline-none focus:border-brand"
        />
      ) : null}

      <div className="flex flex-col gap-0.5">
        {shown.map((f) => (
          <Link
            key={f.value}
            href={f.href}
            className={
              'flex items-center gap-2 rounded-md px-1.5 py-1 text-[13px] transition ' +
              (f.active ? 'font-semibold text-brand' : 'text-ink-dim hover:bg-sand-s2 hover:text-ink')
            }
          >
            <span className="flex-1 truncate">{f.value}</span>
            <span className="font-mono text-[11px] text-ink-faint">{f.count}</span>
          </Link>
        ))}
      </div>

      {!q && hiddenCount > 0 ? (
        <button type="button" onClick={() => setExpanded(true)} className="mt-1 text-[12px] text-brand hover:underline">
          展开全部 {filtered.length} 项 ↓
        </button>
      ) : null}
      {!q && expanded && filtered.length > initial ? (
        <button type="button" onClick={() => setExpanded(false)} className="mt-1 text-[12px] text-ink-faint hover:text-ink">
          收起 ↑
        </button>
      ) : null}
    </div>
  )
}
