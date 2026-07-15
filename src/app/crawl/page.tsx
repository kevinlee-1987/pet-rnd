import { tryGetPageAuthContext } from '../api/_shared/auth'
import { SignInNotice } from '../_shared/sign-in-notice'
import { AppShell } from '../_shell/app-shell'
import { CrawlManager } from './crawl-manager'

export const dynamic = 'force-dynamic'

export default async function CrawlPage() {
  const context = await tryGetPageAuthContext()
  if (!context) return <SignInNotice />

  return (
    <AppShell active="crawl">
      <div className="px-4 py-6 md:px-7 md:py-8">
        <div className="mb-6">
          <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-brand">Batch crawl</p>
          <h1 className="mt-2 text-[clamp(24px,3.4vw,32px)] font-semibold tracking-tight">批量抓取任务</h1>
          <p className="mt-2 max-w-[66ch] text-sm text-ink-dim">
            粘贴一批品牌域名 → 自动拆成任务列表 → 由浏览器扩展逐站领取、抓取产品入库、回写状态。
            服务器抓不动的站(封 bot 的日本大牌、Cafe24、Cloudflare 挡的站)在你真实浏览器里能打开,所以扩展能抓。
          </p>
        </div>
        <CrawlManager />
      </div>
    </AppShell>
  )
}
