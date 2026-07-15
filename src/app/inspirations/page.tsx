import Link from 'next/link'
import { prisma } from '@/infrastructure/prisma/client'
import { PrismaInspirationRepository } from '@/modules/intelligence/infrastructure/prisma-inspiration-repository'
import { tryGetPageAuthContext } from '../api/_shared/auth'
import { SignInNotice } from '../_shared/sign-in-notice'
import { AppShell } from '../_shell/app-shell'

export const dynamic = 'force-dynamic'

export default async function InspirationsPage() {
  const context = await tryGetPageAuthContext()
  if (!context) return <SignInNotice />

  const inspirations = await new PrismaInspirationRepository(prisma).listByTenant(context.tenantId, 50)

  return (
    <AppShell active="boards">
      <div className="px-4 py-6 md:px-7 md:py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-brand">Inspiration</p>
            <h1 className="mt-2 text-[clamp(24px,3.4vw,32px)] font-semibold tracking-tight">灵感收藏</h1>
            <p className="mt-2 max-w-[62ch] text-sm text-ink-dim">
              从产品库收藏而来的灵感。外部素材一律保留来源引用,权利状态固定为
              <span className="mx-1 font-mono text-brand">REFERENCE_ONLY</span>,不会被标记为企业自有资产。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/inspiration-boards" className="rounded-full border border-line-strong px-4 py-2 text-sm text-ink-dim hover:border-brand hover:text-brand">灵感板</Link>
            <Link href="/library" className="rounded-full border border-line-strong px-4 py-2 text-sm text-ink-dim hover:border-brand hover:text-brand">去产品库收藏</Link>
          </div>
        </div>

        {inspirations.length > 0 ? (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/30 bg-brand-soft px-5 py-4">
            <div>
              <p className="text-sm font-semibold text-brand">已收藏 {inspirations.length} 个灵感 · 下一步:提炼成开发机会</p>
              <p className="mt-0.5 text-xs text-ink-dim">把相关灵感组合成机会,说明「为什么开发」,进入向导第 2 步。</p>
            </div>
            <Link href="/opportunities" className="shrink-0 rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-ink">
              提炼机会 →
            </Link>
          </div>
        ) : null}

        {inspirations.length > 0 ? (
          <div className="[column-gap:1rem] columns-1 sm:columns-2 lg:columns-3 xl:columns-4">
            {inspirations.map((item) => {
              const href = item.sourceProductId ? `/products/${item.sourceProductId}` : (item.sourceUrl ?? '#')
              return (
                <Link
                  key={item.id}
                  href={href}
                  className="group relative mb-4 block break-inside-avoid overflow-hidden rounded-2xl border border-line bg-sand-surface shadow-card transition hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lift"
                >
                  {item.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.imageUrl.includes('cdn.shopify.com') ? `${item.imageUrl}${item.imageUrl.includes('?') ? '&' : '?'}width=600` : item.imageUrl}
                      alt={item.title}
                      loading="lazy"
                      className="block w-full bg-sand-s2 object-cover"
                    />
                  ) : (
                    <div className="grid h-40 place-items-center bg-sand-s2 text-xs text-ink-faint">无图</div>
                  )}
                  <span className="absolute left-2.5 top-2.5 rounded-full bg-sand-surface/85 px-2 py-0.5 text-[10px] font-medium text-amber-700 backdrop-blur">
                    {item.rightsStatus ?? 'REFERENCE_ONLY'}
                  </span>
                  <div className="px-3.5 pb-3.5 pt-3">
                    <h3 className="text-[14.5px] font-medium leading-snug tracking-tight text-ink">{item.title}</h3>
                    {item.brandName ? <p className="mt-0.5 font-mono text-[11px] text-ink-faint">{item.brandName}</p> : null}
                    {item.note ? <p className="mt-1.5 text-[12.5px] leading-5 text-ink-dim">{item.note}</p> : null}
                  </div>
                </Link>
              )
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-line-strong p-12 text-center text-sm text-ink-dim">
            暂无灵感收藏。去 <Link href="/library" className="text-brand">产品库</Link> 点「收藏」。
          </div>
        )}
      </div>
    </AppShell>
  )
}
