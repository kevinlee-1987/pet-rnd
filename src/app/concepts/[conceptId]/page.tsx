import Link from 'next/link'
import { notFound } from 'next/navigation'
import { prisma } from '@/infrastructure/prisma/client'
import { allowedConceptTransitions } from '@/modules/innovation/domain/concept-state'
import { PrismaConceptRepository } from '@/modules/innovation/infrastructure/prisma-concept-repository'
import { PrismaVisual3DRepository } from '@/modules/visual-3d/infrastructure/prisma-visual-3d-repository'
import { PrismaConceptImageRepository } from '@/modules/knowledge-ai/infrastructure/prisma-concept-image-repository'
import { tryGetPageAuthContext } from '../../api/_shared/auth'
import { SignInNotice } from '../../_shared/sign-in-notice'
import { AppShell } from '../../_shell/app-shell'
import { CommentThread } from '../../_shared/comment-thread'
import { ConceptEditor } from './concept-editor'
import { Visual3DPanel } from './visual-3d-panel'
import { ConceptImagePanel } from './concept-image-panel'

export const dynamic = 'force-dynamic'

const statusLabels: Record<string, string> = {
  DRAFT: '草稿',
  EVALUATING: '评审中',
  APPROVED: '已批准',
  REJECTED: '已否决',
  CONVERTED_TO_PROJECT: '已转项目',
}

export default async function ConceptDetailPage({ params }: { params: Promise<{ conceptId: string }> }) {
  const context = await tryGetPageAuthContext()
  if (!context) return <SignInNotice />

  const { conceptId } = await params
  const concept = await new PrismaConceptRepository(prisma).getDetail(context.tenantId, conceptId)
  if (!concept) notFound()

  const allowedTransitions = allowedConceptTransitions(concept.status).map((status) => ({
    value: status,
    label: statusLabels[status] ?? status,
  }))

  const visualRepo = new PrismaVisual3DRepository(prisma)
  const imageRepo = new PrismaConceptImageRepository(prisma)
  const [visualsByVersion, imagesByVersion] = await Promise.all([
    Promise.all(
      concept.versions.map(async (version) => {
        const visuals = await visualRepo.listByConceptVersion(context.tenantId, version.id)
        return [version.id, visuals] as const
      }),
    ).then((entries) => new Map(entries)),
    Promise.all(
      concept.versions.map(async (version) => {
        const images = await imageRepo.listByConceptVersion(context.tenantId, version.id)
        return [version.id, images] as const
      }),
    ).then((entries) => new Map(entries)),
  ])

  return (
    <AppShell active="concepts">
      <div className="px-4 py-6 md:px-7 md:py-8">
        <Link href="/concepts" className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand">← 返回概念列表</Link>

        <div className="flex flex-wrap items-center gap-3">
          <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-brand">Concept</p>
          <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-medium text-brand">
            {statusLabels[concept.status] ?? concept.status}
          </span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-[clamp(22px,3vw,30px)] font-semibold tracking-tight">{concept.title}</h1>
          <Link
            href={`/concepts/${concept.id}/canvas`}
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white shadow-card transition hover:bg-brand-ink"
          >
            🎨 打开概念画布
          </Link>
        </div>
        <p className="mt-1.5 font-mono text-[12px] text-ink-faint">
          来源机会 <Link href={`/opportunities/${concept.opportunityId}`} className="text-brand">{concept.opportunityId}</Link>
        </p>
        <p className="mt-3 inline-block rounded-lg bg-amber-50 px-3 py-1.5 text-[12px] text-amber-700">
          ⚠ 概念图与 3D 视觉产物均为「视觉概念」,不可用于工程与制造。
        </p>

        <section className="mt-8">
          <ConceptEditor
            conceptId={concept.id}
            currentStatus={statusLabels[concept.status] ?? concept.status}
            canFastApprove={['DRAFT', 'EVALUATING'].includes(concept.status)}
            isApproved={concept.status === 'APPROVED'}
            allowedTransitions={allowedTransitions}
          />
        </section>

        <section className="mt-10">
          <h2 className="text-lg font-semibold">版本（{concept.versions.length}）</h2>
          <div className="mt-4 grid gap-3">
            {concept.versions.map((version) => (
              <div key={version.id} className="rounded-2xl border border-line bg-sand-surface p-5 shadow-card">
                <div className="flex items-center justify-between">
                  <p className="font-semibold">v{version.version}</p>
                  <span className="rounded-full bg-sand-chip px-3 py-1 text-xs text-ink-dim">{version.status}</span>
                </div>
                <p className="mt-2 text-sm leading-6 text-ink-dim">{version.content.summary}</p>
                <ConceptImagePanel conceptVersionId={version.id} images={imagesByVersion.get(version.id) ?? []} />
                <Visual3DPanel conceptVersionId={version.id} visuals={visualsByVersion.get(version.id) ?? []} />
              </div>
            ))}
          </div>
        </section>
        <section className="mt-6"><CommentThread entityType="ProductConcept" entityId={concept.id} /></section>
      </div>
    </AppShell>
  )
}
