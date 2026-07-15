import { hasCapability } from '@/modules/identity/domain/capability'
import { tryGetPageAuthContext } from '../../api/_shared/auth'
import { aiConfigService } from '../../api/settings/ai/route'
import { SignInNotice } from '../../_shared/sign-in-notice'
import { AppShell } from '../../_shell/app-shell'
import { AiManager } from './ai-manager'

export const dynamic = 'force-dynamic'

export default async function ModelsPage() {
  const context = await tryGetPageAuthContext()
  if (!context) return <SignInNotice />

  const canManage = hasCapability(context.role, 'tenant.manage')
  const view = canManage ? await aiConfigService().getView(context) : null

  return (
    <AppShell active="models">
      <div className="mx-auto max-w-4xl px-4 py-6 md:px-7 md:py-8">
        <div className="mb-6">
          <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-brand">AI model settings</p>
          <h1 className="mt-2 text-[clamp(24px,3.4vw,32px)] font-semibold tracking-tight">模型配置</h1>
          <p className="mt-2 max-w-[66ch] text-sm text-ink-dim">
            接入各家大模型,全部走官方接口。为每个厂商粘贴 API Key、开关启用、测试连通、用 key 拉取可用模型;
            再在底部把「视觉解析 / 概念生图 / 3D」各绑定到一个厂商与模型。API Key 加密入库,不回显明文。
          </p>
        </div>

        {view ? (
          <AiManager initial={view} />
        ) : (
          <div className="rounded-2xl border border-line bg-sand-surface p-6 text-sm text-ink-dim shadow-card">
            仅管理员(OWNER / ADMIN)可配置模型。你当前的角色是 <span className="font-mono text-ink">{context.role}</span>,
            如需接入模型请联系工作区管理员。
          </div>
        )}
      </div>
    </AppShell>
  )
}
