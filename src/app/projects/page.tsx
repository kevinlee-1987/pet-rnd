import Link from 'next/link'
import { prisma } from '@/infrastructure/prisma/client'
import { PrismaConceptRepository } from '@/modules/innovation/infrastructure/prisma-concept-repository'
import { PrismaProjectRepository } from '@/modules/product-definition/infrastructure/prisma-project-repository'
import { tryGetPageAuthContext } from '../api/_shared/auth'
import { SignInNotice } from '../_shared/sign-in-notice'
import { AppShell } from '../_shell/app-shell'
import { ProjectCreateForm } from './project-create-form'
import { projectStatusLabels } from './project-status-labels'

export const dynamic = 'force-dynamic'

function statusClass(status: string): string {
  if (status === 'PRODUCTION_READY' || status === 'CLOSED') return 'bg-brand-soft text-brand'
  if (status === 'CANCELLED') return 'bg-red-100 text-red-700'
  if (status === 'ON_HOLD') return 'bg-amber-100 text-amber-700'
  return 'bg-sand-chip text-ink-dim'
}

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const context = await tryGetPageAuthContext()
  if (!context) return <SignInNotice />

  const sp = await searchParams
  const initialConceptId = typeof sp.conceptId === 'string' ? sp.conceptId : ''

  const [projects, concepts] = await Promise.all([
    new PrismaProjectRepository(prisma).list(context.tenantId, 50),
    new PrismaConceptRepository(prisma).list(context.tenantId, 100),
  ])
  const approvedConcepts = concepts
    .filter((concept) => concept.status === 'APPROVED')
    .map((concept) => ({ id: concept.id, title: concept.title }))

  return (
    <AppShell active="projects">
      <div className="px-4 py-6 md:px-7 md:py-8">
        <div className="mb-6">
          <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-brand">Projects · 步骤 4</p>
          <h1 className="mt-2 text-[clamp(24px,3.4vw,32px)] font-semibold tracking-tight">开发资料 · 项目</h1>
          <p className="mt-2 max-w-[62ch] text-sm text-ink-dim">
            开发项目从已批准的概念转换而来,引用被冻结的概念版本。内含产品定义 · BOM · 供应商报价 · 样品 · IP 门禁;量产就绪由完整门禁把关。
          </p>
        </div>

        <ProjectCreateForm approvedConcepts={approvedConcepts} initialConceptId={initialConceptId} />

        <div className="mt-8 grid gap-3">
          {projects.map((project) => (
            <Link
              key={project.id}
              href={`/projects/${project.id}`}
              className="rounded-2xl border border-line bg-sand-surface p-5 shadow-card transition hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lift"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold tracking-tight">{project.name}</h2>
                  <p className="mt-1 font-mono text-[11px] text-ink-faint">{project.code}</p>
                </div>
                <span className={'rounded-full px-3 py-1 text-xs font-medium ' + statusClass(project.status)}>
                  {projectStatusLabels[project.status] ?? project.status}
                </span>
              </div>
            </Link>
          ))}

          {projects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line-strong p-12 text-center text-sm text-ink-dim">
              暂无开发项目。先把一个概念推进到「已批准」,再从上方转为项目。
            </div>
          ) : null}
        </div>
      </div>
    </AppShell>
  )
}
