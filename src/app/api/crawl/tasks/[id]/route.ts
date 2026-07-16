import { NextResponse } from 'next/server'
import { prisma } from '@/infrastructure/prisma/client'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import { failFromError, getServerAuthContext } from '../../../_shared/auth'
import { ok } from '../../../_shared/json'
import { crawlAuthOk, crawlTenantId } from '../../next/route'

export const dynamic = 'force-dynamic'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, x-ingest-token',
}

export function OPTIONS(): NextResponse {
  return new NextResponse(null, { status: 204, headers: CORS })
}

/** 扩展回写任务结果:status(done/failed/pending)+ 抓取数 + 消息。 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  if (!crawlAuthOk(request)) return NextResponse.json({ ok: false, error: '令牌无效' }, { status: 401, headers: CORS })
  const { id } = await params
  const tenantId = crawlTenantId()
  try {
    const body = (await request.json().catch(() => ({}))) as { status?: unknown; productCount?: unknown; message?: unknown }
    const status = ['pending', 'running', 'done', 'failed'].includes(String(body.status)) ? (body.status as string) : undefined
    const owned = await prisma.crawlTask.findFirst({ where: { id, tenantId }, select: { id: true } })
    if (!owned) return NextResponse.json({ ok: false, error: '任务不存在' }, { status: 404, headers: CORS })
    await prisma.crawlTask.update({
      where: { id },
      data: {
        status: status as never,
        productCount: typeof body.productCount === 'number' ? body.productCount : undefined,
        message: typeof body.message === 'string' ? body.message.slice(0, 300) : undefined,
      },
    })
    return NextResponse.json({ ok: true }, { headers: CORS })
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : '更新失败' }, { status: 400, headers: CORS })
  }
}

/** 软删脏任务(死域名/重复域名)→ 进回收站,可恢复。会话鉴权 + source.manage,只删本租户的。 */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  try {
    const context = await getServerAuthContext(request)
    assertAuthorized(context, 'source.manage')
    const { id } = await params
    const updated = await prisma.crawlTask.updateMany({
      where: { id, tenantId: context.tenantId, deletedAt: null },
      data: { deletedAt: new Date() },
    })
    if (updated.count === 0) return failFromError(new Error('任务不存在'), 'CRAWL_TASK_NOT_FOUND', '任务不存在', 404)
    return ok({ deleted: updated.count })
  } catch (error) {
    return failFromError(error, 'CRAWL_TASK_DELETE_FAILED', '任务删除失败', 400)
  }
}
