import Link from 'next/link'
import { notFound } from 'next/navigation'
import { prisma } from '@/infrastructure/prisma/client'
import { PrismaProductLibraryRepository } from '@/modules/product-library/infrastructure/prisma-product-library-repository'
import { tryGetPageAuthContext } from '../../api/_shared/auth'
import { SignInNotice } from '../../_shared/sign-in-notice'
import { AppShell } from '../../_shell/app-shell'
import { ProductGallery } from './product-gallery'
import { DetailActions } from './detail-actions'
import { ProductCard } from '../../library/product-card'
import { SourceRightsNotice } from '../../_shared/source-image-rights'

export const dynamic = 'force-dynamic'

function Dim({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[92px_1fr] gap-x-3.5 gap-y-1 border-b border-line px-4 py-3 last:border-b-0 text-[13.5px]">
      <dt className="pt-0.5 font-mono text-[12px] text-ink-faint">{label}</dt>
      <dd className="m-0 text-ink">{children}</dd>
    </div>
  )
}

function Chips({ items }: { items: (string | null)[] }) {
  const valid = items.filter((i): i is string => !!i)
  if (valid.length === 0) return <span className="text-ink-faint">—</span>
  return (
    <div className="flex flex-wrap gap-1.5">
      {valid.map((i) => <span key={i} className="rounded-md bg-sand-chip px-2 py-0.5 text-[12px] text-ink-dim">{i}</span>)}
    </div>
  )
}

export default async function ProductDetailPage({ params }: { params: Promise<{ productId: string }> }) {
  const context = await tryGetPageAuthContext()
  if (!context) return <SignInNotice />

  const { productId } = await params
  const repo = new PrismaProductLibraryRepository(prisma)
  const product = await repo.getDetail(context.tenantId, productId)
  if (!product) notFound()

  const similar = await repo.findSimilar(context.tenantId, productId, 8)
  const a = product.analysis

  return (
    <AppShell active="library">
      <div className="px-4 py-6 md:px-7 md:py-8">
        <Link href="/library" className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand">← 返回产品库</Link>

        <div className="grid grid-cols-1 gap-7 lg:grid-cols-[1.05fr_1fr]">
          <ProductGallery
            images={product.imageUrls}
            palette={a?.colorPalette ?? []}
            category={a?.category ?? null}
            title={product.title}
          />

          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight">{product.title}</h1>
                <p className="mt-1.5 font-mono text-[12.5px] text-ink-faint">
                  {product.brandName} · <a href={product.sourceUrl} target="_blank" rel="noreferrer" className="text-brand">来源</a>
                  {product.price ? ` · 参考价 ${product.currency ?? ''} ${product.price}` : ''}
                </p>
              </div>
            </div>

            <div className="mt-4">
              <DetailActions productId={product.id} snapshotId={product.snapshotId} />
            </div>

            <div className="mt-4">
              <SourceRightsNotice brandName={product.brandName} />
            </div>

            {a ? (
              <div className="mt-5 overflow-hidden rounded-2xl border border-line">
                <div className="flex items-center gap-2 border-b border-line bg-sand-s2 px-4 py-2.5 text-[13px] font-semibold">
                  <span className="grid h-4 w-4 place-items-center rounded bg-brand text-[10px] text-white">AI</span>
                  视觉解析 · 9 个维度
                  {a.model ? <span className="ml-auto font-mono text-[11px] font-normal text-ink-faint">{a.model}</span> : null}
                </div>
                <dl className="m-0">
                  <Dim label="品类">{a.category ?? '—'}</Dim>
                  <Dim label="风格"><Chips items={[a.style]} /></Dim>
                  <Dim label="色彩搭配">
                    {a.colorPalette.length > 0 ? (
                      <div className="flex gap-1.5">
                        {a.colorPalette.map((c, i) => <span key={i} className="h-6 w-6 rounded-md border border-black/5" style={{ background: c }} />)}
                      </div>
                    ) : '—'}
                  </Dim>
                  <Dim label="材质"><Chips items={[a.material]} /></Dim>
                  <Dim label="结构设计">{a.structure ?? '—'}</Dim>
                  <Dim label="功能设计">{a.functionDesign ?? '—'}</Dim>
                  <Dim label="目标人群">{a.audience ?? '—'}</Dim>
                  <Dim label="价格档"><Chips items={[a.priceTier]} /></Dim>
                  <Dim label="卖点"><span className="italic">{a.sellingPoint ?? '—'}</span></Dim>
                </dl>
              </div>
            ) : (
              <div className="mt-5 rounded-2xl border border-dashed border-line-strong p-8 text-center text-sm text-ink-dim">
                该产品还没有 AI 视觉解析。点上方「重新 AI 解析」触发,稍后刷新查看 9 维结果。
              </div>
            )}
          </div>
        </div>

        {similar.length > 0 ? (
          <section className="mt-10">
            <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-brand">Similar</p>
            <h2 className="mt-1.5 text-[19px] font-semibold tracking-tight">找相似 · 同类风格与属性</h2>
            <div className="mt-4 [column-gap:1rem] columns-1 sm:columns-2 lg:columns-3 xl:columns-4">
              {similar.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </section>
        ) : (
          <p className="mt-10 text-[13px] text-ink-faint">
            暂无相似产品 — 库里同类越多,「找相似」越准。去<span className="text-brand"> 发现台 </span>抓取更多产品。
          </p>
        )}
      </div>
    </AppShell>
  )
}
