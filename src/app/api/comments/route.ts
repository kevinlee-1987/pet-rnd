import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import { prisma } from '@/infrastructure/prisma/client'
import { failFromError, getServerAuthContext } from '../_shared/auth'
import { ok } from '../_shared/json'

export const dynamic = 'force-dynamic'

const ENTITY_TYPES = new Set(['DevelopmentProject', 'Opportunity', 'ProductConcept', 'SourceProduct'])

/** 列出某实体的评论(按时间正序),附作者名。tenantId 作用域。 */
export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const url = new URL(request.url)
    const entityType = url.searchParams.get('entityType')?.trim() ?? ''
    const entityId = url.searchParams.get('entityId')?.trim() ?? ''
    if (!entityType || !entityId) throw new Error('entityType 与 entityId 必填')

    const rows = await prisma.comment.findMany({
      where: { tenantId: context.tenantId, entityType, entityId },
      orderBy: { createdAt: 'asc' },
      take: 200,
      select: { id: true, userId: true, body: true, createdAt: true },
    })
    const userIds = [...new Set(rows.map((r) => r.userId))]
    const users = await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, email: true } })
    const nameOf = new Map(users.map((u) => [u.id, u.name ?? u.email]))

    return ok({
      comments: rows.map((r) => ({
        id: r.id,
        author: nameOf.get(r.userId) ?? r.userId,
        isSelf: r.userId === context.userId,
        body: r.body,
        createdAt: r.createdAt.toISOString(),
      })),
    })
  } catch (error) {
    return failFromError(error, 'COMMENTS_READ_FAILED', '评论读取失败')
  }
}

/** 发一条评论。任意已认证成员可评论。 */
export async function POST(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const body = (await request.json().catch(() => ({}))) as { entityType?: unknown; entityId?: unknown; body?: unknown }
    if (typeof body.entityType !== 'string' || !ENTITY_TYPES.has(body.entityType)) throw new Error('非法 entityType')
    if (typeof body.entityId !== 'string' || !body.entityId.trim()) throw new Error('entityId 不能为空')
    if (typeof body.body !== 'string' || !body.body.trim()) throw new Error('评论内容不能为空')

    const created = await prisma.comment.create({
      data: {
        tenantId: context.tenantId,
        entityType: body.entityType,
        entityId: body.entityId.trim(),
        userId: context.userId,
        body: body.body.trim().slice(0, 2000),
      },
      select: { id: true, createdAt: true },
    })

    await new PrismaAuditSink(prisma).record(
      auditEventFromContext(context, {
        action: 'comment.created',
        entityType: body.entityType,
        entityId: body.entityId.trim(),
        metadata: { commentId: created.id },
      }),
    )

    return ok({ id: created.id, createdAt: created.createdAt.toISOString() }, { status: 201 })
  } catch (error) {
    return failFromError(error, 'COMMENT_CREATE_FAILED', '评论发布失败', 400)
  }
}
