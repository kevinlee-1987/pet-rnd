import { aiConfigService } from '../../../route'
import { failFromError, getServerAuthContext } from '../../../../../_shared/auth'
import { ok } from '../../../../../_shared/json'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function POST(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params
  try {
    const context = await getServerAuthContext(request)
    const body = (await request.json().catch(() => ({}))) as { key?: unknown }
    const config = await aiConfigService().pullModels(context, provider, body.key)
    return ok({ config })
  } catch (error) {
    return failFromError(error, 'AI_PROVIDER_MODELS_FAILED', '拉取模型失败', 400)
  }
}
