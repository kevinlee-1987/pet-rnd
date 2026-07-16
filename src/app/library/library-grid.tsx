'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ProductCard, type CardProduct } from './product-card'

const PAGE_SIZE = 60

function matches(product: CardProduct, q: string): boolean {
  const hay = [product.title, product.category, product.style, product.material, product.priceTier, product.brandName]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  return hay.includes(q)
}

export function LibraryGrid({
  initialProducts,
  total,
  filters,
  hiddenView = false,
}: {
  initialProducts: CardProduct[]
  total: number
  filters: Record<string, string>
  hiddenView?: boolean
}) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [selectMode, setSelectMode] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [collecting, setCollecting] = useState(false)
  const [toast, setToast] = useState('')

  // 无限滚动:首屏 SSR 的 initialProducts 为第一页,滚到底追加。
  const [products, setProducts] = useState<CardProduct[]>(initialProducts)
  const [loading, setLoading] = useState(false)
  const [reachedEnd, setReachedEnd] = useState(initialProducts.length >= total)
  const loadingRef = useRef(false)

  // 筛选变化(SSR 重渲染)时重置分页。
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setProducts(initialProducts)
    setReachedEnd(initialProducts.length >= total)
  }, [initialProducts, total])

  const loadMore = useCallback(async () => {
    if (loadingRef.current || reachedEnd) return
    loadingRef.current = true
    setLoading(true)
    try {
      const params = new URLSearchParams(filters)
      params.set('offset', String(products.length))
      params.set('limit', String(PAGE_SIZE))
      if (hiddenView) params.set('hidden', 'true')
      const res = await fetch(`/api/products?${params.toString()}`)
      const data = (await res.json()) as { ok: boolean; data?: { products: CardProduct[]; hasMore: boolean } }
      if (data.ok && data.data) {
        setProducts((prev) => {
          const seen = new Set(prev.map((p) => p.id))
          const fresh = data.data!.products.filter((p) => !seen.has(p.id))
          return [...prev, ...fresh]
        })
        if (!data.data.hasMore || data.data.products.length === 0) setReachedEnd(true)
      }
    } catch {
      /* 忽略,下次滚动再试 */
    } finally {
      loadingRef.current = false
      setLoading(false)
    }
  }, [filters, products.length, reachedEnd, hiddenView])

  // 用窗口滚动监听「接近底部」触发,不依赖 masonry columns 布局下会错位的哨兵。
  useEffect(() => {
    if (reachedEnd) return
    const onScroll = () => {
      const nearBottom = window.innerHeight + window.scrollY >= document.body.scrollHeight - 800
      if (nearBottom) void loadMore()
    }
    onScroll() // 首屏若不够高立即补一页
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [loadMore, reachedEnd])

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

  // 隐藏/恢复单个:直接从当前视图移除。
  function onHidden(id: string) {
    setProducts((prev) => prev.filter((p) => p.id !== id))
  }

  const activeFilterCount = Object.keys(filters).length

  // 按当前筛选批量隐藏/恢复。
  async function bulkHide() {
    if (!hiddenView && activeFilterCount === 0) return
    const verb = hiddenView ? '恢复' : '隐藏'
    if (!window.confirm(`确定${verb}当前筛选条件下的全部产品？（可逆）`)) return
    try {
      const res = await fetch('/api/products/hide-bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filters, hidden: !hiddenView }),
      })
      const d = (await res.json()) as { ok: boolean; data?: { count: number } }
      if (res.ok && d.ok) {
        setToast(`已${verb} ${d.data?.count ?? 0} 款`)
        router.refresh()
        setTimeout(() => setToast(''), 3000)
      }
    } catch { /* ignore */ }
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
        {/* 按当前筛选批量隐藏/恢复(去噪音) */}
        {(hiddenView || activeFilterCount > 0) ? (
          <button
            type="button"
            onClick={bulkHide}
            className={'rounded-xl border px-3.5 py-2 text-sm font-medium transition ' + (hiddenView ? 'border-brand bg-brand-soft text-brand' : 'border-line-strong bg-sand-surface text-ink-dim hover:border-[#c5372c] hover:text-[#c5372c]')}
          >
            {hiddenView ? '恢复筛选结果' : '隐藏筛选结果'}
          </button>
        ) : null}
        <a
          href={hiddenView ? '/library' : '/library?hidden=true'}
          className="rounded-xl border border-line-strong bg-sand-surface px-3.5 py-2 text-sm font-medium text-ink-dim transition hover:border-brand hover:text-brand"
        >
          {hiddenView ? '← 返回产品库' : '查看已隐藏'}
        </a>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-[13px] text-ink-dim">
          已加载 <b className="text-ink">{products.length}</b> / 共 {total} 款
          {q ? `（筛出 ${filtered.length}）` : ''}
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
              hiddenView={hiddenView}
              onHidden={onHidden}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-line-strong p-12 text-center text-sm text-ink-dim">
          没有匹配「{query}」的产品。
        </div>
      )}

      {/* 无限滚动哨兵 + 状态(仅在未搜索时翻页;搜索是对已加载集的即时过滤) */}
      {!q ? (
        <div className="mt-6 flex justify-center py-4 text-[13px] text-ink-faint">
          {loading ? '加载中…' : reachedEnd ? `已加载全部 ${products.length} 款` : '滚动加载更多…'}
        </div>
      ) : null}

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
