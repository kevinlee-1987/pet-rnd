import Link from 'next/link'
import { prisma } from '@/infrastructure/prisma/client'
import { tryGetPageAuthContext } from '../api/_shared/auth'
import { SignInNotice } from '../_shared/sign-in-notice'
import { AppShell } from '../_shell/app-shell'
import { BrandForm } from './brand-form'
import { DiscoveryButton } from './discovery-button'
import { FetchProductForm } from './fetch-product-form'

export const dynamic = 'force-dynamic'

export default async function BrandsPage() {
  const context = await tryGetPageAuthContext()
  if (!context) return <SignInNotice />
  const [brands, jobs] = await Promise.all([
    prisma.brand.findMany({
      where: { tenantId: context.tenantId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        domain: true,
        enabled: true,
        policy: true,
        updatedAt: true,
      },
    }),
    prisma.job.findMany({
      where: { tenantId: context.tenantId },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        type: true,
        status: true,
        idempotencyKey: true,
        result: true,
        error: true,
        createdAt: true,
      },
    }),
  ])

  return (
    <AppShell active="discover">
      <div className="px-4 py-6 md:px-7 md:py-8">
        <Link href="/discover" className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand">← 返回发现台</Link>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-brand">Source config</p>
            <h1 className="mt-2 text-[clamp(24px,3.4vw,32px)] font-semibold tracking-tight">品牌 / 域名来源</h1>
            <p className="mt-2 max-w-[62ch] text-sm text-ink-dim">
              配置要发现的品牌官网与电商店铺,触发 sitemap 发现或手动抓取产品页。产品会带 AI 视觉解析进入全球产品库。
            </p>
          </div>
          <span className="rounded-xl border border-line bg-sand-surface px-3 py-2 font-mono text-[11px] text-ink-faint">Tenant {context.tenantId}</span>
        </div>

        <section className="mt-6"><BrandForm /></section>

        <section className="mt-6 grid gap-4">
          {brands.map((brand) => (
            <article key={brand.id} className="rounded-2xl border border-line bg-sand-surface p-5 shadow-card">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-lg font-semibold tracking-tight">{brand.name}</h2>
                    <span className={brand.enabled ? 'rounded-full bg-brand-soft px-3 py-1 text-xs font-medium text-brand' : 'rounded-full bg-red-100 px-3 py-1 text-xs font-medium text-red-700'}>
                      {brand.enabled ? '启用' : '停用'}
                    </span>
                  </div>
                  <p className="mt-1.5 font-mono text-sm text-ink-dim">{brand.domain}</p>
                  <pre className="mt-3 max-h-48 overflow-auto rounded-xl border border-line bg-sand-s2 p-3 text-xs leading-5 text-ink-dim">
                    {JSON.stringify(brand.policy, null, 2)}
                  </pre>
                </div>
                <div className="space-y-3 lg:w-[340px]">
                  {brand.enabled ? (
                    <>
                      <DiscoveryButton brandId={brand.id} />
                      <FetchProductForm brandId={brand.id} />
                    </>
                  ) : (
                    <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                      来源已停用,无法触发发现或抓取任务。
                    </div>
                  )}
                  <BrandForm
                    brand={{ id: brand.id, name: brand.name, domain: brand.domain, enabled: brand.enabled, policy: brand.policy }}
                  />
                </div>
              </div>
            </article>
          ))}
          {brands.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line-strong p-12 text-center text-sm text-ink-dim">
              还没有品牌来源。用上方表单添加一个官网 / 店铺。
            </div>
          ) : null}
        </section>

        <section className="mt-8 rounded-2xl border border-line bg-sand-surface p-5 shadow-card">
          <h2 className="text-lg font-semibold">最近任务</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="font-mono text-[11px] uppercase tracking-wide text-ink-faint">
                <tr>
                  <th className="py-2 font-normal">Type</th><th className="py-2 font-normal">Status</th>
                  <th className="py-2 font-normal">Idempotency</th><th className="py-2 font-normal">Created</th>
                  <th className="py-2 font-normal">Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {jobs.map((job) => (
                  <tr key={job.id}>
                    <td className="py-2 font-mono text-xs text-brand">{job.type}</td>
                    <td className="py-2 text-ink-dim">{job.status}</td>
                    <td className="py-2 font-mono text-xs text-ink-faint">{job.idempotencyKey}</td>
                    <td className="py-2 text-ink-faint">{job.createdAt.toISOString().slice(0, 19).replace('T', ' ')}</td>
                    <td className="py-2 text-red-600">{job.error ?? '-'}</td>
                  </tr>
                ))}
                {jobs.length === 0 ? (
                  <tr><td colSpan={5} className="py-6 text-center text-ink-faint">暂无任务</td></tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AppShell>
  )
}
