import Link from 'next/link'
import { prisma } from '@/infrastructure/prisma/client'
import { PrismaInspirationRepository } from '@/modules/intelligence/infrastructure/prisma-inspiration-repository'
import { PrismaOpportunityRepository } from '@/modules/intelligence/infrastructure/prisma-opportunity-repository'
import { tryGetPageAuthContext } from '../api/_shared/auth'
import { SignInNotice } from '../_shared/sign-in-notice'
import { AppShell } from '../_shell/app-shell'
import { OpportunityCreateForm } from './opportunity-create-form'

export const dynamic = 'force-dynamic'

const statusLabels: Record<string, string> = {
  DRAFT: '草稿', RESEARCHING: '调研中', READY_FOR_REVIEW: '待评审', APPROVED: '已批准', REJECTED: '已否决', ON_HOLD: '搁置',
}

function statusClass(status: string): string {
  if (status === 'APPROVED') return 'bg-brand-soft text-brand'
  if (status === 'REJECTED') return 'bg-red-100 text-red-700'
  if (status === 'READY_FOR_REVIEW') return 'bg-amber-100 text-amber-700'
  return 'bg-sand-chip text-ink-dim'
}

export default async function OpportunitiesPage() {
  const context = await tryGetPageAuthContext()
  if (!context) return <SignInNotice />

  const [opportunities, inspirations] = await Promise.all([
    new PrismaOpportunityRepository(prisma).list(context.tenantId, 50),
    new PrismaInspirationRepository(prisma).listByTenant(context.tenantId, 100),
  ])

  return (
    <AppShell active="opportunities">
      <div className="px-4 py-6 md:px-7 md:py-8">
        <div className="mb-6">
          <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-brand">Opportunities · 步骤 2</p>
          <h1 className="mt-2 text-[clamp(24px,3.4vw,32px)] font-semibold tracking-tight">提炼方向 · 机会</h1>
          <p className="mt-2 max-w-[62ch] text-sm text-ink-dim">
            把收藏的多个灵感组合成机会,说明为什么开发。机会经调研、评审后可推进为概念与开发项目。
          </p>
        </div>

        <OpportunityCreateForm
          inspirations={inspirations.map((inspiration) => ({
            id: inspiration.id,
            title: inspiration.title,
            imageUrl: inspiration.imageUrl,
            brandName: inspiration.brandName,
          }))}
        />

        <div className="mt-8 grid gap-3">
          {opportunities.map((opportunity) => (
            <Link
              key={opportunity.id}
              href={`/opportunities/${opportunity.id}`}
              className="rounded-2xl border border-line bg-sand-surface p-5 shadow-card transition hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lift"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold tracking-tight">{opportunity.title}</h2>
                  <p className="mt-1.5 font-mono text-[11px] text-ink-faint">
                    {opportunity.evidenceCount} 条证据{opportunity.score !== null ? ` · 评分 ${opportunity.score}` : ''}
                  </p>
                </div>
                <span className={'rounded-full px-3 py-1 text-xs font-medium ' + statusClass(opportunity.status)}>
                  {statusLabels[opportunity.status] ?? opportunity.status}
                </span>
              </div>
            </Link>
          ))}

          {opportunities.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line-strong p-12 text-center text-sm text-ink-dim">
              暂无机会。用上方表单从灵感组合出第一个机会。
            </div>
          ) : null}
        </div>
      </div>
    </AppShell>
  )
}
