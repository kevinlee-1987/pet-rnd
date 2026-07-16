'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ProductThumb, stableHeight } from '../_shell/product-thumb'

export interface CardProduct {
  id: string
  snapshotId: string | null
  title: string
  brandName: string
  imageUrl: string | null
  category: string | null
  style: string | null
  priceTier: string | null
  material: string | null
  colorPalette: string[]
  analyzed: boolean
}

/** Shopify CDN 图按需缩放,省流量、快加载。 */
function sizedImage(url: string): string {
  if (!url.includes('cdn.shopify.com')) return url
  return url.includes('?') ? `${url}&width=600` : `${url}?width=600`
}

interface ProductCardProps {
  product: CardProduct
  selectable?: boolean
  selected?: boolean
  onToggle?: (product: CardProduct) => void
  /** true = 当前在「已隐藏」视图,按钮为「恢复」;否则为「隐藏」。 */
  hiddenView?: boolean
  onHidden?: (id: string) => void
}

export function ProductCard({ product, selectable, selected, onToggle, hiddenView, onHidden }: ProductCardProps) {
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [imgError, setImgError] = useState(false)
  const [hiding, setHiding] = useState(false)
  const showImage = Boolean(product.imageUrl) && !imgError

  async function toggleHidden(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    if (hiding) return
    setHiding(true)
    try {
      const res = await fetch(`/api/products/${product.id}/hide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hidden: !hiddenView }),
      })
      if (res.ok) onHidden?.(product.id)
    } finally {
      setHiding(false)
    }
  }

  async function save(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    if (!product.snapshotId || saved || busy) return
    setBusy(true)
    try {
      const res = await fetch('/api/inspirations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snapshotId: product.snapshotId }),
      })
      const payload = (await res.json()) as { ok: boolean }
      if (res.ok && payload.ok) setSaved(true)
    } finally {
      setBusy(false)
    }
  }

  function toggle(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    onToggle?.(product)
  }

  // 去重:归一后 style/material 可能都为「其他」,避免重复标签(及 React 重复 key)。
  const tags = [...new Set([product.category, product.style, product.material].filter((t): t is string => !!t))]

  return (
    <Link
      href={`/products/${product.id}`}
      className={
        'group relative mb-4 block break-inside-avoid overflow-hidden rounded-2xl border bg-sand-surface shadow-card transition hover:-translate-y-0.5 hover:shadow-lift ' +
        (selected ? 'border-brand ring-2 ring-brand/30' : 'border-line hover:border-line-strong')
      }
    >
      <div className="relative">
        {showImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={sizedImage(product.imageUrl!)}
            alt={product.title}
            loading="lazy"
            decoding="async"
            onError={() => setImgError(true)}
            className="block w-full bg-sand-s2 object-cover"
          />
        ) : (
          <ProductThumb palette={product.colorPalette} category={product.category} height={stableHeight(product.id)} />
        )}

        {selectable ? (
          <button
            type="button"
            onClick={toggle}
            aria-label={selected ? '取消选择' : '选择'}
            className={
              'absolute left-2.5 top-2.5 grid h-6 w-6 place-items-center rounded-md border text-[13px] font-bold shadow-card transition ' +
              (selected ? 'border-brand bg-brand text-white' : 'border-line-strong bg-sand-surface text-transparent group-hover:text-ink-faint')
            }
          >
            ✓
          </button>
        ) : null}

        <button
          type="button"
          onClick={save}
          className={
            'absolute right-2.5 top-2.5 rounded-full border px-3 py-1.5 text-xs font-semibold shadow-card transition ' +
            (saved
              ? 'border-brand bg-brand text-white'
              : 'border-line-strong bg-sand-surface text-ink opacity-0 group-hover:opacity-100')
          }
        >
          {saved ? '✓ 已收藏' : '＋ 收藏'}
        </button>

        {product.priceTier ? (
          <span className="absolute bottom-2.5 left-2.5 rounded-full border border-line bg-sand-surface/85 px-2.5 py-0.5 font-mono text-[11px] text-ink-dim backdrop-blur">
            {product.priceTier}
          </span>
        ) : null}

        <button
          type="button"
          onClick={toggleHidden}
          title={hiddenView ? '恢复到产品库' : '隐藏此产品（噪音剔除，可恢复）'}
          className={
            'absolute bottom-2.5 right-2.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-card transition ' +
            (hiddenView
              ? 'border-brand bg-brand text-white'
              : 'border-line-strong bg-sand-surface/90 text-ink-dim opacity-0 backdrop-blur hover:border-[#c5372c] hover:text-[#c5372c] group-hover:opacity-100')
          }
        >
          {hiding ? '…' : hiddenView ? '↩ 恢复' : '隐藏'}
        </button>
      </div>

      <div className="px-3.5 pb-3.5 pt-3">
        <h3 className="text-[14.5px] font-medium leading-snug tracking-tight text-ink">{product.title}</h3>
        <p className="mt-0.5 font-mono text-[11px] text-ink-faint">{product.brandName}</p>
        {product.analyzed ? (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {product.category ? <span className="rounded-md bg-brand-soft px-2 py-0.5 text-[11px] text-brand">{product.category}</span> : null}
            {tags.slice(1).map((t) => (
              <span key={t} className="rounded-md bg-sand-chip px-2 py-0.5 text-[11px] text-ink-dim">{t}</span>
            ))}
          </div>
        ) : (
          <p className="mt-2.5 font-mono text-[11px] text-ink-faint">· 待 AI 解析 ·</p>
        )}
        {product.colorPalette.length > 0 ? (
          <div className="mt-2.5 flex gap-1">
            {product.colorPalette.slice(0, 5).map((c, i) => (
              <span key={i} className="h-[15px] w-[15px] rounded border border-black/5" style={{ background: c }} />
            ))}
          </div>
        ) : null}
      </div>
    </Link>
  )
}
