import Link from 'next/link'
import { prisma } from '@/infrastructure/prisma/client'
import { PrismaConceptRepository } from '@/modules/innovation/infrastructure/prisma-concept-repository'
import { PrismaOpportunityRepository } from '@/modules/intelligence/infrastructure/prisma-opportunity-repository'
import { tryGetPageAuthContext } from '../api/_shared/auth'
import { SignInNotice } from '../_shared/sign-in-notice'
import { AppShell } from '../_shell/app-shell'
import { ConceptCreateForm } from './concept-create-form'

export const dynamic = 'force-dynamic'

const statusLabels: Record<string, string> = {
  DRAFT: '草稿', EVALUATING: '评审中', APPROVED: '已批准', REJECTED: '已否决', CONVERTED_TO_PROJECT: '已转项目',
}

function statusClass(status: string): string {
  if (status === 'APPROVED' || status === 'CONVERTED_TO_PROJECT') return 'bg-brand-soft text-brand'
  if (status === 'REJECTED') return 'bg-red-100 text-red-700'
  if (status === 'EVALUATING') return 'bg-amber-100 text-amber-700'
  return 'bg-sand-chip text-ink-dim'
}

export default async function ConceptsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const context = await tryGetPageAuthContext()
  if (!context) return <SignInNotice />

  const sp = await searchParams
  const initialOpportunityId = typeof sp.opportunityId === 'string' ? sp.opportunityId : ''

  const [concepts, opportunities] = await Promise.all([
    new PrismaConceptRepository(prisma).list(context.tenantId, 50),
    new PrismaOpportunityRepository(prisma).list(context.tenantId, 100),
  ])
  const approvedOpportunities = opportunities
    .filter((opportunity) => opportunity.status === 'APPROVED')
    .map((opportunity) => ({ id: opportunity.id, title: opportunity.title }))

  return (
    <AppShell active="concepts">
      <div className="px-4 py-6 md:px-7 md:py-8">
        <div className="mb-6">
          <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-brand">Concepts · 步骤 3</p>
          <h1 className="mt-2 text-[clamp(24px,3.4vw,32px)] font-semibold tracking-tight">概念设计</h1>
          <p className="mt-2 max-w-[62ch] text-sm text-ink-dim">
            概念从已批准的机会派生,拥有版本化记录并经评审;每个版本可挂 AI 概念图与 3D 视觉。只有已批准概念可转为开发项目。
          </p>
        </div>

        <ConceptCreateForm approvedOpportunities={approvedOpportunities} initialOpportunityId={initialOpportunityId} />

        <div className="mt-8 grid gap-3">
          {concepts.map((concept) => (
            <Link
              key={concept.id}
              href={`/concepts/${concept.id}`}
              className="rounded-2xl border border-line bg-sand-surface p-5 shadow-card transition hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lift"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold tracking-tight">{concept.title}</h2>
                  <p className="mt-1.5 font-mono text-[11px] text-ink-faint">
                    {concept.versionCount} 个版本{concept.latestVersion !== null ? ` · 最新 v${concept.latestVersion}` : ''}
                  </p>
                </div>
                <span className={'rounded-full px-3 py-1 text-xs font-medium ' + statusClass(concept.status)}>
                  {statusLabels[concept.status] ?? concept.status}
                </span>
              </div>
            </Link>
          ))}

          {concepts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line-strong p-12 text-center text-sm text-ink-dim">
              暂无概念。先把一个机会推进到「已批准」,再从上方创建概念。
            </div>
          ) : null}
        </div>
      </div>
    </AppShell>
  )
}
