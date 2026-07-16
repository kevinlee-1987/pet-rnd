'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

interface Brand {
  id: string
  name: string
  domain: string
  enabled: boolean
}

export function DiscoveryConsole({ brands }: { brands: Brand[] }) {
  const router = useRouter()
  const [query, setQuery] = useState('中高端、可拆洗的北欧风宠物窝,适合都市养猫')
  const [importUrl, setImportUrl] = useState('')
  const [importBrand, setImportBrand] = useState(brands[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [log, setLog] = useState<string[]>([])
  const [streaming, setStreaming] = useState(false)
  const [newCount, setNewCount] = useState(0)
  const [preview, setPreview] = useState<Array<{ id: string; title: string; category: string | null; colorPalette: string[] }>>([])
  const [showAllBrands, setShowAllBrands] = useState(false)
  const BRAND_PREVIEW = 10

  const enabled = brands.filter((b) => b.enabled)

  function push(line: string) {
    setLog((prev) => [line, ...prev].slice(0, 8))
  }

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
  async function fetchProducts() {
    const res = await fetch('/api/products')
    const data = (await res.json()) as {
      data: { products: Array<{ id: string; title: string; category: string | null; colorPalette: string[] }> }
    }
    return data.data.products
  }

  async function discover() {
    if (enabled.length === 0) return
    setBusy(true)
    setStreaming(true)
    setNewCount(0)
    setPreview([])
    try {
      const baseline = (await fetchProducts()).length
      const runId = Date.now()
      for (const brand of enabled) {
        const res = await fetch(`/api/brands/${brand.id}/discover`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          // 手动「发现」每次强制重跑(唯一幂等键),以便重新抓取新产品。
          body: JSON.stringify({ idempotencyKey: `discover:${brand.id}:${runId}` }),
        })
        push(res.ok ? `已派发发现任务 · ${brand.name}(${brand.domain})` : `发现失败 · ${brand.name}`)
      }
      push(`已按查询「${query.slice(0, 18)}…」在 ${enabled.length} 个来源发现,产品带 AI 解析陆续进库…`)
      // 流式:轮询产品库,展示新入库产品实时流入。
      for (let i = 0; i < 12; i += 1) {
        await sleep(2000)
        const now = await fetchProducts()
        setNewCount(Math.max(0, now.length - baseline))
        setPreview(now.slice(0, 8))
      }
    } finally {
      setBusy(false)
      setStreaming(false)
      router.refresh()
    }
  }

  async function importStore() {
    if (!importUrl.trim() || !importBrand) return
    setBusy(true)
    try {
      const res = await fetch(`/api/brands/${importBrand}/fetch-product`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: importUrl.trim() }),
      })
      const payload = (await res.json()) as { ok: boolean; error?: { message: string } }
      push(res.ok && payload.ok ? `已导入解析 · ${importUrl.slice(0, 40)}` : `导入失败 · ${payload.error?.message ?? ''}`)
      if (res.ok && payload.ok) setImportUrl('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      {/* 大搜索 */}
      <div className="rounded-[18px] border border-line-strong bg-sand-surface p-5 shadow-card">
        <div className="flex items-center gap-3 border-b border-line pb-4">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-[22px] w-[22px] text-brand">
            <circle cx="11" cy="11" r="7" /><path d="m21 21-4-4" />
          </svg>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full bg-transparent text-[clamp(16px,2.2vw,19px)] outline-none placeholder:text-ink-faint"
            placeholder="描述你想找的产品方向…"
          />
          <button
            type="button"
            onClick={discover}
            disabled={busy || enabled.length === 0}
            className="shrink-0 rounded-[10px] bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-ink disabled:opacity-60"
          >
            {busy ? '发现中…' : '发现'}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="mr-1 font-mono text-[12px] text-ink-faint">搜索范围 · {brands.length} 个来源</span>
          {(showAllBrands ? brands : brands.slice(0, BRAND_PREVIEW)).map((b) => (
            <span
              key={b.id}
              className={
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12.5px] ' +
                (b.enabled ? 'border-line bg-sand-chip text-ink-dim' : 'border-line bg-sand-chip/50 text-ink-faint line-through')
              }
            >
              <span className={'h-[7px] w-[7px] rounded-full ' + (b.enabled ? 'bg-brand' : 'bg-ink-faint')} />
              {b.domain}
            </span>
          ))}
          {brands.length > BRAND_PREVIEW ? (
            <button
              type="button"
              onClick={() => setShowAllBrands((v) => !v)}
              className="rounded-full border border-line-strong px-3 py-1 text-[12.5px] text-ink-dim transition hover:border-brand hover:text-brand"
            >
              {showAllBrands ? '收起' : `展开全部 ${brands.length} 个 ↓`}
            </button>
          ) : null}
          <Link href="/brands" className="rounded-full border border-dashed border-line-strong px-3 py-1 text-[12.5px] text-brand">
            + 配置品牌 / 域名
          </Link>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <select
            value={importBrand}
            onChange={(e) => setImportBrand(e.target.value)}
            className="rounded-[10px] border border-line-strong bg-sand-s2 px-3 py-2.5 text-[13px] outline-none"
          >
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <input
            value={importUrl}
            onChange={(e) => setImportUrl(e.target.value)}
            placeholder="粘贴品牌官网或电商店铺链接,一键导入解析…"
            className="min-w-[220px] flex-1 rounded-[10px] border border-line-strong bg-sand-s2 px-3 py-2.5 text-[13px] outline-none"
          />
          <button
            type="button"
            onClick={importStore}
            disabled={busy || !importUrl.trim() || !importBrand}
            className="rounded-[10px] border border-line-strong bg-sand-surface px-4 py-2.5 text-[13px] transition hover:border-brand hover:text-brand disabled:opacity-60"
          >
            导入解析
          </button>
        </div>
      </div>

      {/* 正在跑的 SKILL / 日志 */}
      <div className="mt-6 flex flex-wrap gap-2.5">
        {[
          ['官网产品解析', 'http-product-page'],
          ['Sitemap 发现', 'http-sitemap'],
          ['AI 视觉解析', 'ai.analyze-product'],
          ['去重与归一', 'snapshot dedupe'],
        ].map(([name, meta]) => (
          <div key={name} className="flex items-center gap-2.5 rounded-xl border border-line bg-sand-surface px-3.5 py-2.5 shadow-card">
            <span className={'h-2 w-2 rounded-full ' + (busy ? 'bg-brand' : 'bg-ink-faint')} />
            <div className="text-[12.5px]">{name}<div className="font-mono text-[11px] text-ink-faint">{meta}</div></div>
          </div>
        ))}
      </div>

      {streaming || newCount > 0 ? (
        <div className="mt-5 rounded-xl border border-brand/30 bg-brand-soft p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-brand">
              {streaming ? <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-brand" /> : null}
              {streaming ? '产品流入中…' : '本次发现完成'} · 已入库 +{newCount} 款
            </p>
            <Link href="/library" className="text-[12px] font-semibold text-brand">去产品库查看全部 →</Link>
          </div>
          {preview.length > 0 ? (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {preview.map((p) => (
                <Link key={p.id} href={`/products/${p.id}`} className="w-28 shrink-0 rounded-lg border border-line bg-sand-surface p-2 transition hover:border-brand/40">
                  <div
                    className="h-14 rounded"
                    style={{ background: p.colorPalette.length >= 2 ? `linear-gradient(145deg, ${p.colorPalette[0]}, ${p.colorPalette[p.colorPalette.length - 1]})` : '#e8e3d8' }}
                  />
                  <p className="mt-1.5 truncate text-[11px] text-ink">{p.title}</p>
                  {p.category ? <span className="text-[10px] text-brand">{p.category}</span> : <span className="text-[10px] text-ink-faint">解析中…</span>}
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {log.length > 0 ? (
        <div className="mt-5 rounded-xl border border-line bg-sand-surface p-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="font-mono text-[11px] uppercase tracking-wide text-ink-faint">派发记录</p>
            <div className="flex gap-3 text-[12px]">
              <button onClick={() => router.refresh()} className="text-ink-dim hover:text-ink">刷新</button>
              <Link href="/library" className="font-semibold text-brand">去产品库 →</Link>
            </div>
          </div>
          <ul className="flex flex-col gap-1.5">
            {log.map((line, i) => (
              <li key={i} className="font-mono text-[12px] text-ink-dim">· {line}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mt-5 text-[13px] text-ink-faint">
          点「发现」在你配置的来源里抓取产品,或粘贴链接导入。产品会带 AI 视觉解析陆续进入 <Link href="/library" className="text-brand">全球产品库</Link>。
        </p>
      )}
    </div>
  )
}
