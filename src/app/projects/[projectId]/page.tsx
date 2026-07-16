import Link from 'next/link'
import { notFound } from 'next/navigation'
import { prisma } from '@/infrastructure/prisma/client'
import { allowedProjectTransitions } from '@/modules/product-definition/domain/project-state'
import { PrismaProjectRepository } from '@/modules/product-definition/infrastructure/prisma-project-repository'
import { PrismaProductDefinitionRepository } from '@/modules/product-definition/infrastructure/prisma-product-definition-repository'
import { PrismaBomRepository } from '@/modules/supply-chain/infrastructure/prisma-bom-repository'
import { PrismaQuoteRepository } from '@/modules/supply-chain/infrastructure/prisma-quote-repository'
import { PrismaCatalogRepository } from '@/modules/supply-chain/infrastructure/prisma-catalog-repository'
import { PrismaSampleRepository } from '@/modules/sourcing-sampling/infrastructure/prisma-sample-repository'
import { PrismaIPRepository } from '@/modules/intellectual-property/infrastructure/prisma-ip-repository'
import { ProductionGateService } from '@/modules/intellectual-property/application/production-gate-service'
import { tryGetPageAuthContext } from '../../api/_shared/auth'
import { SignInNotice } from '../../_shared/sign-in-notice'
import { AppShell } from '../../_shell/app-shell'
import { ProjectStatusEditor } from './project-status-editor'
import { GatePanel, type GateItem } from './gate-panel'
import { DefinitionPanel } from './definition-panel'
import { BomPanel } from './bom-panel'
import { QuotePanel } from './quote-panel'
import { SamplePanel } from './sample-panel'
import { IPPanel } from './ip-panel'
import { AttachmentPanel } from './attachment-panel'
import { AssignControl } from './assign-control'
import { CommentThread } from '../../_shared/comment-thread'
import { projectStatusLabels } from '../project-status-labels'

export const dynamic = 'force-dynamic'

export default async function ProjectDetailPage({ params }: { params: Promise<{ projectId: string }> }) {
  const context = await tryGetPageAuthContext()
  if (!context) return <SignInNotice />

  const { projectId } = await params
  const project = await new PrismaProjectRepository(prisma).getDetail(context.tenantId, projectId)
  if (!project) notFound()

  const allowedTransitions = allowedProjectTransitions(project.status).map((status) => ({
    value: status,
    label: projectStatusLabels[status] ?? status,
  }))

  const definitions = await new PrismaProductDefinitionRepository(prisma).listByProject(
    context.tenantId,
    project.id,
  )

  const bomRepo = new PrismaBomRepository(prisma)
  const bomSummaries = await bomRepo.listByProject(context.tenantId, project.id)
  const boms = (
    await Promise.all(bomSummaries.map((summary) => bomRepo.getDetail(context.tenantId, summary.id)))
  ).filter((bom): bom is NonNullable<typeof bom> => bom !== null)

  const ipRepo = new PrismaIPRepository(prisma)
  const [comparison, suppliers, samples, ipRisks, ipClearances] = await Promise.all([
    new PrismaQuoteRepository(prisma).compareByProject(context.tenantId, project.id),
    new PrismaCatalogRepository(prisma).listSuppliers(context.tenantId, 100),
    new PrismaSampleRepository(prisma).listByProject(context.tenantId, project.id),
    ipRepo.listRisks(context.tenantId, project.id),
    ipRepo.listClearances(context.tenantId, project.id),
  ])

  const attachmentRows = await prisma.projectAsset.findMany({
    where: { projectId: project.id, asset: { tenantId: context.tenantId } },
    orderBy: { createdAt: 'desc' },
    select: { purpose: true, filename: true, createdAt: true, asset: { select: { id: true, storageKey: true, rightsStatus: true } } },
  })
  const attachments = attachmentRows.map((r) => ({
    assetId: r.asset.id,
    storageKey: r.asset.storageKey,
    filename: r.filename,
    purpose: r.purpose,
    rightsStatus: r.asset.rightsStatus,
    createdAt: r.createdAt.toISOString(),
  }))

  const frozenDefinitions = definitions
    .filter((definition) => definition.status === 'FROZEN')
    .map((definition) => ({ id: definition.id, version: definition.version }))
  const frozenBoms = boms
    .filter((bom) => bom.status === 'FROZEN')
    .map((bom) => ({ id: bom.id, version: bom.version }))

  const gate = await new ProductionGateService(prisma).evaluate(context.tenantId, project.id)
  const s = gate?.signals
  const gateItems: GateItem[] = s
    ? [
        { label: '已批准的概念版本', ok: !!s.approvedConceptVersionId },
        { label: '已冻结的产品定义', ok: !!s.frozenDefinitionVersionId },
        { label: '已冻结的 BOM', ok: !!s.frozenBomVersionId },
        { label: '已批准的最终样品', ok: !!s.approvedFinalSampleId },
        { label: '必要测试通过', ok: s.requiredTestsPassed, toggle: 'testsPassed' },
        { label: '权属与贡献完整', ok: s.ownershipComplete, toggle: 'ownershipComplete' },
        { label: '知识产权放行', ok: !!s.ipClearanceId },
        {
          label: '无未关闭的 ORANGE / RED 风险',
          ok: !s.openRiskLevels.some((l) => l === 'ORANGE' || l === 'RED'),
          detail: s.openRiskLevels.filter((l) => l === 'ORANGE' || l === 'RED').join(' ') || undefined,
        },
      ]
    : []

  // 下一步引导:按流水线顺序找第一个未完成的步骤,让用户不必在 6 个面板里找路。
  const hasQuote = comparison.rows.length > 0
  const nextStep: { label: string; hint: string; href: string } | null = !s
    ? null
    : !s.frozenDefinitionVersionId
      ? { label: '建并冻结产品定义', hint: '定义是打样与门禁的前提', href: '#definition' }
      : !s.frozenBomVersionId
        ? { label: '建并冻结 BOM', hint: '算清用料与成本', href: '#bom' }
        : !hasQuote
          ? { label: '添加供应商报价', hint: '多供应商比价', href: '#quote' }
          : !s.approvedFinalSampleId
            ? { label: '打样并批准', hint: '引用冻结的定义 + BOM', href: '#sample' }
            : !s.ipClearanceId || s.openRiskLevels.some((l) => l === 'ORANGE' || l === 'RED')
              ? { label: 'IP 放行 / 处置高风险', hint: '清掉高风险并记录放行', href: '#ip' }
              : !s.requiredTestsPassed || !s.ownershipComplete
                ? { label: '签核量产门禁', hint: '测试通过 + 权属完整', href: '#gate' }
                : null

  return (
    <AppShell active="projects">
      <div className="px-4 py-6 md:px-7 md:py-8">
        <Link href="/projects" className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand">← 返回项目列表</Link>

        <div className="flex flex-wrap items-center gap-3">
          <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-brand">Project · 开发资料</p>
          <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-medium text-brand">
            {projectStatusLabels[project.status] ?? project.status}
          </span>
          <span className="rounded-full bg-sand-chip px-3 py-1 text-xs text-ink-dim">{project.confidentiality}</span>
        </div>
        <h1 className="mt-2 text-[clamp(22px,3vw,30px)] font-semibold tracking-tight">{project.name}</h1>
        <p className="mt-1 font-mono text-[13px] text-ink-faint">{project.code}</p>
        {project.conceptId ? (
          <p className="mt-1 font-mono text-[12px] text-ink-faint">
            来源概念 <Link href={`/concepts/${project.conceptId}`} className="text-brand">{project.conceptTitle ?? project.conceptId}</Link>
          </p>
        ) : null}

        {/* 区块跳转导航 + 门禁进度 */}
        <nav className="sticky top-[53px] z-[5] -mx-4 mt-5 flex flex-wrap items-center gap-1.5 border-b border-line bg-sand/85 px-4 py-2.5 backdrop-blur md:-mx-7 md:px-7">
          {gate ? (
            <span
              className={
                'mr-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ' +
                (gate.allowed ? 'bg-brand-soft text-brand' : 'bg-amber-100 text-amber-700')
              }
            >
              门禁 {gateItems.filter((i) => i.ok).length}/{gateItems.length}
            </span>
          ) : null}
          {[
            gate ? { id: 'gate', label: '门禁' } : null,
            { id: 'definition', label: '产品定义' },
            { id: 'bom', label: 'BOM' },
            { id: 'quote', label: '报价' },
            { id: 'sample', label: '样品' },
            { id: 'ip', label: 'IP' },
            { id: 'attachments', label: '附件' },
          ]
            .filter((x): x is { id: string; label: string } => x !== null)
            .map((x) => (
              <a
                key={x.id}
                href={`#${x.id}`}
                className="rounded-full px-2.5 py-1 text-[12px] text-ink-dim transition hover:bg-sand-s2 hover:text-brand"
              >
                {x.label}
              </a>
            ))}
        </nav>

        {nextStep ? (
          <a href={nextStep.href} className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/30 bg-brand-soft px-5 py-4 transition hover:border-brand">
            <div className="flex items-center gap-3">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-brand text-sm text-white">→</span>
              <div>
                <p className="text-sm font-semibold text-brand">下一步：{nextStep.label}</p>
                <p className="mt-0.5 text-xs text-ink-dim">{nextStep.hint}</p>
              </div>
            </div>
            <span className="rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white">去处理 ↓</span>
          </a>
        ) : gate?.allowed && !['PRODUCTION_READY', 'CLOSED', 'CANCELLED'].includes(project.status) ? (
          <div className="mt-5 flex items-center gap-3 rounded-2xl border border-brand/30 bg-brand-soft px-5 py-4">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-brand text-sm text-white">✓</span>
            <p className="text-sm font-semibold text-brand">全部门禁已通过 · 可推进到「量产就绪」</p>
          </div>
        ) : project.status === 'PRODUCTION_READY' ? (
          <div className="mt-5 flex items-center gap-3 rounded-2xl border border-brand/30 bg-brand-soft px-5 py-4">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-brand text-sm text-white">✓</span>
            <p className="text-sm font-semibold text-brand">已达量产就绪 · 开发资料齐备</p>
          </div>
        ) : null}

        <section className="mt-6 scroll-mt-28">
          <ProjectStatusEditor
            projectId={project.id}
            currentStatus={projectStatusLabels[project.status] ?? project.status}
            allowedTransitions={allowedTransitions}
            gateAllowed={gate ? gate.allowed : undefined}
            gateBlocking={gateItems.filter((i) => !i.ok).length}
          />
          <AssignControl projectId={project.id} />
        </section>

        {gate ? (
          <section id="gate" className="mt-6 scroll-mt-28"><GatePanel projectId={project.id} items={gateItems} allowed={gate.allowed} openHighRisks={s ? s.openRiskLevels.filter((l) => l === 'ORANGE' || l === 'RED') : []} /></section>
        ) : null}

        <section id="definition" className="mt-6 scroll-mt-28"><DefinitionPanel projectId={project.id} definitions={definitions} seedBrief={project.conceptTitle ? `基于概念《${project.conceptTitle}》的「${project.name}」产品定义。开发目标：` : `「${project.name}」产品定义。开发目标：`} /></section>
        <section id="bom" className="mt-6 scroll-mt-28"><BomPanel projectId={project.id} boms={boms} /></section>
        <section id="quote" className="mt-6 scroll-mt-28">
          <QuotePanel
            projectId={project.id}
            targetCost={comparison.targetCost}
            rows={comparison.rows}
            suppliers={suppliers.map((s) => ({ id: s.id, code: s.code, name: s.name }))}
          />
        </section>
        <section id="sample" className="mt-6 scroll-mt-28">
          <SamplePanel
            projectId={project.id}
            samples={samples}
            frozenDefinitions={frozenDefinitions}
            frozenBoms={frozenBoms}
            suppliers={suppliers.map((s) => ({ id: s.id, code: s.code, name: s.name }))}
          />
        </section>
        <section id="ip" className="mt-6 scroll-mt-28">
          <IPPanel
            projectId={project.id}
            risks={ipRisks}
            clearances={ipClearances.map((c) => ({
              id: c.id,
              jurisdictions: c.jurisdictions,
              conclusion: c.conclusion,
              reviewedAt: c.reviewedAt.toISOString(),
            }))}
          />
        </section>
        <section id="attachments" className="mt-6 scroll-mt-28"><AttachmentPanel projectId={project.id} initial={attachments} /></section>
        <section id="discussion" className="mt-6 scroll-mt-28"><CommentThread entityType="DevelopmentProject" entityId={project.id} /></section>
      </div>
    </AppShell>
  )
}
