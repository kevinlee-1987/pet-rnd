import { aiConfigService } from '../route'
import { failFromError, getServerAuthContext } from '../../../_shared/auth'
import { ok } from '../../../_shared/json'

export const dynamic = 'force-dynamic'

export async function PUT(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const body = (await request.json().catch(() => ({}))) as { bindings?: unknown }
    const view = await aiConfigService().saveBindings(context, body.bindings)
    return ok(view)
  } catch (error) {
    return failFromError(error, 'AI_BINDINGS_SAVE_FAILED', '能力绑定保存失败', 400)
  }
}
