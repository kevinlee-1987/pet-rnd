import Link from 'next/link'
import { prisma } from '@/infrastructure/prisma/client'
import type { LibraryFilters } from '@/modules/product-library/domain/product-library'
import { PrismaProductLibraryRepository } from '@/modules/product-library/infrastructure/prisma-product-library-repository'
import { tryGetPageAuthContext } from '../api/_shared/auth'
import { SignInNotice } from '../_shared/sign-in-notice'
import { AppShell } from '../_shell/app-shell'
import { LibraryGrid } from './library-grid'

export const dynamic = 'force-dynamic'

const FILTER_KEYS = ['category', 'style', 'priceTier', 'audience', 'material'] as const
type FilterKey = (typeof FILTER_KEYS)[number]

const FACET_TITLES: Record<FilterKey, string> = {
  category: '品类',
  style: '风格',
  priceTier: '价格档',
  audience: '目标人群',
  material: '材质',
}

function buildHref(current: LibraryFilters, key: FilterKey, value: string | null): string {
  const next: Record<string, string> = {}
  for (const k of FILTER_KEYS) {
    const v = current[k]
    if (v) next[k] = v
  }
  if (value === null) delete next[key]
  else next[key] = value
  const qs = new URLSearchParams(next).toString()
  return qs ? `/library?${qs}` : '/library'
}

export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const context = await tryGetPageAuthContext()
  if (!context) return <SignInNotice />

  const sp = await searchParams
  const filters: LibraryFilters = {}
  for (const key of FILTER_KEYS) {
    const raw = sp[key]
    const value = Array.isArray(raw) ? raw[0] : raw
    if (value) filters[key] = value
  }

  const repo = new PrismaProductLibraryRepository(prisma)
  const [products, facets, total] = await Promise.all([
    repo.query(context.tenantId, filters, 60),
    repo.facets(context.tenantId, filters),
    repo.totalCount(context.tenantId, filters),
  ])

  const activeFilters = FILTER_KEYS.filter((k) => filters[k])

  return (
    <AppShell active="library">
      <div className="px-4 py-6 md:px-7 md:py-8">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-brand">Global library</p>
            <h1 className="mt-2 text-[clamp(24px,3.4vw,32px)] font-semibold tracking-tight">全球产品库</h1>
            <p className="mt-2 max-w-[62ch] text-sm text-ink-dim">
              跨品牌、跨渠道汇聚的产品,按 AI 解析出的多维标签筛选。悬停卡片可收藏进灵感板,点开看完整视觉解析。
            </p>
          </div>
          <a
            href={`/api/products/export${activeFilters.length > 0 ? '?' + new URLSearchParams(filters as Record<string, string>).toString() : ''}`}
            className="shrink-0 rounded-full border border-line-strong px-4 py-2 text-sm text-ink-dim transition hover:border-brand hover:text-brand"
          >
            ↓ 导出 CSV
          </a>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-[210px_1fr]">
          {/* facets */}
          <aside className="hidden self-start md:block">
            {activeFilters.length > 0 ? (
              <div className="mb-4 flex flex-wrap items-center gap-1.5">
                {activeFilters.map((k) => (
                  <Link
                    key={k}
                    href={buildHref(filters, k, null)}
                    className="rounded-full bg-brand-soft px-2.5 py-1 text-[11px] text-brand hover:bg-brand hover:text-white"
                  >
                    {FACET_TITLES[k]}: {filters[k]} ✕
                  </Link>
                ))}
                <Link href="/library" className="text-[11px] text-ink-faint hover:text-ink">清除全部</Link>
              </div>
            ) : null}
            {FILTER_KEYS.map((key) => {
              const list = facets[key]
              if (list.length === 0) return null
              return (
                <div key={key} className="border-b border-line py-3">
                  <h4 className="mb-2 font-mono text-[12px] uppercase tracking-wide text-ink-dim">{FACET_TITLES[key]}</h4>
                  <div className="flex flex-col gap-0.5">
                    {list.map((facet) => {
                      const on = filters[key] === facet.value
                      return (
                        <Link
                          key={facet.value}
                          href={buildHref(filters, key, on ? null : facet.value)}
                          className={
                            'flex items-center gap-2 rounded-md px-1.5 py-1 text-[13px] transition ' +
                            (on ? 'font-semibold text-brand' : 'text-ink-dim hover:bg-sand-s2 hover:text-ink')
                          }
                        >
                          <span className="flex-1">{facet.value}</span>
                          <span className="font-mono text-[11px] text-ink-faint">{facet.count}</span>
                        </Link>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </aside>

          {/* grid */}
          <div>
            {products.length > 0 ? (
              <LibraryGrid initialProducts={products} total={total} filters={filters as Record<string, string>} />
            ) : (
              <div className="rounded-2xl border border-dashed border-line-strong p-12 text-center">
                <p className="text-sm text-ink-dim">
                  {activeFilters.length > 0 ? '当前筛选下没有产品。' : '产品库还是空的。'}
                </p>
                <Link href={activeFilters.length > 0 ? '/library' : '/discover'} className="mt-3 inline-block rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white">
                  {activeFilters.length > 0 ? '清除筛选' : '去发现台抓取产品'}
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  )
}
