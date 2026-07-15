import { prisma } from '@/infrastructure/prisma/client'
import { tryGetPageAuthContext } from '../api/_shared/auth'
import { SignInNotice } from '../_shared/sign-in-notice'
import { AppShell } from '../_shell/app-shell'
import { DiscoveryConsole } from './discovery-console'

export const dynamic = 'force-dynamic'

export default async function DiscoverPage() {
  const context = await tryGetPageAuthContext()
  if (!context) return <SignInNotice />

  const brands = await prisma.brand.findMany({
    where: { tenantId: context.tenantId },
    orderBy: { createdAt: 'desc' },
    select: { id: true, name: true, domain: true, enabled: true },
  })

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
        <DiscoveryConsole brands={brands} />
      </div>
    </AppShell>
  )
}
