'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ProductCard, type CardProduct } from './product-card'

function matches(product: CardProduct, q: string): boolean {
  const hay = [product.title, product.category, product.style, product.material, product.priceTier, product.brandName]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  return hay.includes(q)
}

export function LibraryGrid({ products }: { products: CardProduct[] }) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [selectMode, setSelectMode] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [collecting, setCollecting] = useState(false)
  const [toast, setToast] = useState('')

  const q = query.trim().toLowerCase()
  const filtered = useMemo(() => (q ? products.filter((p) => matches(p, q)) : products), [products, q])

  // 搜索建议:当前库里出现频次最高的品类/风格,点一下即填入搜索。
  const suggestions = useMemo(() => {
    const count = new Map<string, number>()
    for (const p of products) for (const v of [p.category, p.style]) if (v) count.set(v, (count.get(v) ?? 0) + 1)
    return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([v]) => v)
  }, [products])

  function toggle(product: CardProduct) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(product.id)) next.delete(product.id)
      else next.add(product.id)
      return next
    })
  }

  async function collectSelected() {
    const targets = filtered.filter((p) => selected.has(p.id) && p.snapshotId)
    if (targets.length === 0) return
    setCollecting(true)
    let done = 0
    try {
      for (const p of targets) {
        const res = await fetch('/api/inspirations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ snapshotId: p.snapshotId }),
        })
        if (res.ok) done += 1
      }
      setToast(`已批量收藏 ${done} 款到灵感板`)
      setSelected(new Set())
      setSelectMode(false)
      router.refresh()
      setTimeout(() => setToast(''), 3000)
    } finally {
      setCollecting(false)
    }
  }

  return (
    <div>
      {/* toolbar */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex flex-1 items-center gap-2 rounded-xl border border-line-strong bg-sand-surface px-3 py-2 shadow-card">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4 text-ink-faint">
            <circle cx="11" cy="11" r="7" /><path d="m21 21-4-4" />
          </svg>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="在结果里搜:品类 / 风格 / 材质 / 关键词…"
            className="w-full bg-transparent text-sm outline-none placeholder:text-ink-faint"
          />
          {query ? (
            <button type="button" onClick={() => setQuery('')} className="text-xs text-ink-faint hover:text-ink">清除</button>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => { setSelectMode((v) => !v); setSelected(new Set()) }}
          className={
            'rounded-xl border px-3.5 py-2 text-sm font-medium transition ' +
            (selectMode ? 'border-brand bg-brand-soft text-brand' : 'border-line-strong bg-sand-surface text-ink-dim hover:border-brand hover:text-brand')
          }
        >
          {selectMode ? '退出多选' : '多选收藏'}
        </button>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-[13px] text-ink-dim">
          <b className="text-ink">{filtered.length}</b>
          {q ? ` / ${products.length}` : ''} 款
        </span>
        {!q && suggestions.length > 0 ? (
          <>
            <span className="text-[12px] text-ink-faint">试试:</span>
            {suggestions.map((s) => (
              <button key={s} type="button" onClick={() => setQuery(s)} className="rounded-full bg-sand-chip px-2.5 py-0.5 text-[12px] text-ink-dim hover:bg-brand-soft hover:text-brand">
                {s}
              </button>
            ))}
          </>
        ) : null}
      </div>

      {filtered.length > 0 ? (
        <div className="[column-gap:1rem] columns-1 sm:columns-2 lg:columns-3 xl:columns-4">
          {filtered.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              selectable={selectMode}
              selected={selected.has(product.id)}
              onToggle={toggle}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-line-strong p-12 text-center text-sm text-ink-dim">
          没有匹配「{query}」的产品。
        </div>
      )}

      {/* 批量收藏动作条 */}
      {selectMode && selected.size > 0 ? (
        <div className="fixed bottom-6 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-full border border-line-strong bg-sand-surface px-4 py-2.5 shadow-lift">
          <span className="text-sm text-ink-dim">已选 <b className="text-ink">{selected.size}</b> 款</span>
          <button
            type="button"
            onClick={collectSelected}
            disabled={collecting}
            className="rounded-full bg-brand px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-brand-ink disabled:opacity-60"
          >
            {collecting ? '收藏中…' : '批量收藏进灵感板'}
          </button>
          <button type="button" onClick={() => setSelected(new Set())} className="text-sm text-ink-faint hover:text-ink">取消</button>
        </div>
      ) : null}

      {toast ? (
        <div className="fixed bottom-6 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-full bg-brand px-4 py-2.5 text-sm font-medium text-white shadow-lift">
          <span>{toast}</span>
          <Link href="/inspirations" className="rounded-full bg-white/20 px-3 py-1 text-xs font-semibold hover:bg-white/30">
            去灵感板 →
          </Link>
        </div>
      ) : null}
    </div>
  )
}
