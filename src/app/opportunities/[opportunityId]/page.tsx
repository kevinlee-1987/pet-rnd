import Link from 'next/link'
import { notFound } from 'next/navigation'
import { prisma } from '@/infrastructure/prisma/client'
import { allowedOpportunityTransitions } from '@/modules/intelligence/domain/opportunity-state'
import { PrismaOpportunityRepository } from '@/modules/intelligence/infrastructure/prisma-opportunity-repository'
import { tryGetPageAuthContext } from '../../api/_shared/auth'
import { SignInNotice } from '../../_shared/sign-in-notice'
import { AppShell } from '../../_shell/app-shell'
import { CommentThread } from '../../_shared/comment-thread'
import { OpportunityEditor } from './opportunity-editor'

export const dynamic = 'force-dynamic'

const statusLabels: Record<string, string> = {
  DRAFT: '草稿',
  RESEARCHING: '调研中',
  READY_FOR_REVIEW: '待评审',
  APPROVED: '已批准',
  REJECTED: '已否决',
  ON_HOLD: '搁置',
}

export default async function OpportunityDetailPage({
  params,
}: {
  params: Promise<{ opportunityId: string }>
}) {
  const context = await tryGetPageAuthContext()
  if (!context) return <SignInNotice />

  const { opportunityId } = await params
  const opportunity = await new PrismaOpportunityRepository(prisma).getDetail(context.tenantId, opportunityId)
  if (!opportunity) notFound()

  const allowedTransitions = allowedOpportunityTransitions(opportunity.status).map((status) => ({
    value: status,
    label: statusLabels[status] ?? status,
  }))

  return (
    <AppShell active="opportunities">
      <div className="px-4 py-6 md:px-7 md:py-8">
        <Link href="/opportunities" className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand">← 返回机会列表</Link>

        <div className="flex flex-wrap items-center gap-3">
          <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-brand">Opportunity</p>
          <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-medium text-brand">
            {statusLabels[opportunity.status] ?? opportunity.status}
          </span>
          {opportunity.score !== null ? (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-700">评分 {opportunity.score}</span>
          ) : null}
        </div>
        <h1 className="mt-2 text-[clamp(22px,3vw,30px)] font-semibold tracking-tight">{opportunity.title}</h1>
        <p className="mt-3 max-w-[62ch] whitespace-pre-wrap text-sm leading-6 text-ink-dim">{opportunity.problem}</p>
        {opportunity.audience ? (
          <p className="mt-2 text-sm text-ink-dim">目标人群:{opportunity.audience}</p>
        ) : null}

        <section className="mt-8">
          <OpportunityEditor
            opportunityId={opportunity.id}
            currentStatus={statusLabels[opportunity.status] ?? opportunity.status}
            canFastApprove={['DRAFT', 'RESEARCHING', 'READY_FOR_REVIEW'].includes(opportunity.status)}
            isApproved={opportunity.status === 'APPROVED'}
            currentScore={opportunity.score}
            allowedTransitions={allowedTransitions}
          />
        </section>

        <section className="mt-10">
          <h2 className="text-lg font-semibold">证据 · 来源灵感（{opportunity.evidence.length}）</h2>
          <p className="mt-1 text-[13px] text-ink-dim">支撑这个开发方向的产品灵感。点卡片查看原产品。</p>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {opportunity.evidence.map((evidence) => {
              const inner = (
                <>
                  {evidence.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={evidence.imageUrl.includes('cdn.shopify.com') ? `${evidence.imageUrl}${evidence.imageUrl.includes('?') ? '&' : '?'}width=500` : evidence.imageUrl}
                      alt={evidence.summary}
                      loading="lazy"
                      className="aspect-square w-full bg-sand-s2 object-cover"
                    />
                  ) : (
                    <div className="grid aspect-square w-full place-items-center bg-sand-s2 text-xs text-ink-faint">无图</div>
                  )}
                  <div className="px-3 pb-3 pt-2.5">
                    <p className="font-mono text-[10px] uppercase tracking-wide text-ink-faint">{evidence.evidenceType}</p>
                    <p className="mt-0.5 line-clamp-2 text-[13px] font-medium leading-snug text-ink">{evidence.summary}</p>
                    {evidence.brandName ? <p className="mt-1 font-mono text-[11px] text-ink-faint">{evidence.brandName}</p> : null}
                  </div>
                </>
              )
              return evidence.sourceProductId ? (
                <Link
                  key={evidence.id}
                  href={`/products/${evidence.sourceProductId}`}
                  className="overflow-hidden rounded-2xl border border-line bg-sand-surface shadow-card transition hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lift"
                >
                  {inner}
                </Link>
              ) : (
                <div key={evidence.id} className="overflow-hidden rounded-2xl border border-line bg-sand-surface shadow-card">
                  {inner}
                </div>
              )
            })}
            {opportunity.evidence.length === 0 ? <p className="text-sm text-ink-faint">暂无证据。</p> : null}
          </div>
        </section>
        <section className="mt-6"><CommentThread entityType="Opportunity" entityId={opportunity.id} /></section>
      </div>
    </AppShell>
  )
}
