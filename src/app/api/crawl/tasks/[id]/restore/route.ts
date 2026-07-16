import { prisma } from '@/infrastructure/prisma/client'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import { failFromError, getServerAuthContext } from '../../../../_shared/auth'
import { ok } from '../../../../_shared/json'

export const dynamic = 'force-dynamic'

/** 从回收站恢复软删的抓取任务(清 deletedAt,保留原状态)。会话鉴权 + source.manage。 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await getServerAuthContext(request)
    assertAuthorized(context, 'source.manage')
    const { id } = await params
    const restored = await prisma.crawlTask.updateMany({
      where: { id, tenantId: context.tenantId, deletedAt: { not: null } },
      data: { deletedAt: null },
    })
    if (restored.count === 0) return failFromError(new Error('任务不存在或未删除'), 'CRAWL_TASK_NOT_FOUND', '任务不存在或未删除', 404)
    return ok({ restored: restored.count })
  } catch (error) {
    return failFromError(error, 'CRAWL_TASK_RESTORE_FAILED', '任务恢复失败', 400)
  }
}
