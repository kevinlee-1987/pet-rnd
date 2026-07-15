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
    const result = await aiConfigService().testProvider(context, provider, body.key)
    return ok(result)
  } catch (error) {
    return failFromError(error, 'AI_PROVIDER_TEST_FAILED', '连通测试失败', 400)
  }
}
