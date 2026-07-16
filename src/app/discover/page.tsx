import { prisma } from '@/infrastructure/prisma/client'
import { tryGetPageAuthContext } from '../api/_shared/auth'
import { SignInNotice } from '../_shared/sign-in-notice'
import { AppShell } from '../_shell/app-shell'
import { DiscoveryConsole } from './discovery-console'
import { OnboardingChecklist, type OnboardingStep } from './onboarding-checklist'

export const dynamic = 'force-dynamic'

export default async function DiscoverPage() {
  const context = await tryGetPageAuthContext()
  if (!context) return <SignInNotice />

  const tenantId = context.tenantId
  const [brands, productCount, inspirationCount, opportunityCount, conceptCount, projectCount] = await Promise.all([
    prisma.brand.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, domain: true, enabled: true },
    }),
    prisma.sourceProduct.count({ where: { tenantId } }),
    prisma.inspirationItem.count({ where: { tenantId } }),
    prisma.opportunity.count({ where: { tenantId } }),
    prisma.productConcept.count({ where: { tenantId } }),
    prisma.developmentProject.count({ where: { tenantId } }),
  ])

  const onboarding: OnboardingStep[] = [
    { key: 'discover', label: '发现产品', hint: '抓取品牌官网/电商,汇入产品库', href: '/library', cta: '去产品库', done: productCount > 0 },
    { key: 'inspire', label: '收藏灵感', hint: '把喜欢的产品收进灵感板', href: '/library', cta: '去收藏', done: inspirationCount > 0 },
    { key: 'opportunity', label: '提炼机会', hint: '从灵感组合出开发方向', href: '/opportunities', cta: '建机会', done: opportunityCount > 0 },
    { key: 'concept', label: '设计概念', hint: '从机会生成概念与 AI 图', href: '/concepts', cta: '建概念', done: conceptCount > 0 },
    { key: 'project', label: '开发项目', hint: '概念转项目,走到量产门禁', href: '/projects', cta: '建项目', done: projectCount > 0 },
  ]

  return (
    <AppShell active="discover">
      <div className="px-4 py-6 md:px-7 md:py-8">
        <div className="mb-6">
          <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-brand">Discover · 步骤 1</p>
          <h1 className="mt-2 text-[clamp(24px,3.4vw,32px)] font-semibold tracking-tight">用一句话,找遍你关注的品牌与官网</h1>
          <p className="mt-2 max-w-[62ch] text-sm text-ink-dim">
            描述你想找的产品方向,系统在你配置的品牌官网、电商店铺里发现产品与图片,并自动做 AI 视觉解析,汇入全球产品库。
          </p>
        </div>
        <OnboardingChecklist steps={onboarding} />
        <DiscoveryConsole brands={brands} />
      </div>
    </AppShell>
  )
}
