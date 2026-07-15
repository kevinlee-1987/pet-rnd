import { aiConfigService } from '../../route'
import { failFromError, getServerAuthContext } from '../../../../_shared/auth'
import { ok } from '../../../../_shared/json'

export const dynamic = 'force-dynamic'

export async function PATCH(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params
  try {
    const context = await getServerAuthContext(request)
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const config = await aiConfigService().patchProvider(context, provider, body)
    return ok({ config })
  } catch (error) {
    return failFromError(error, 'AI_PROVIDER_UPDATE_FAILED', '厂商配置更新失败', 400)
  }
}
