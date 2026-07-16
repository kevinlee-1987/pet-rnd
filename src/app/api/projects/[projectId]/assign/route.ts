import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import { prisma } from '@/infrastructure/prisma/client'
import { PrismaNotificationSink } from '@/infrastructure/notifications/prisma-notification-sink'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import { failFromError, getServerAuthContext } from '../../../_shared/auth'
import { ok } from '../../../_shared/json'

export const dynamic = 'force-dynamic'

/** 把项目某步指派/提醒给一名成员 → 给对方发通知。需 project.write。 */
export async function POST(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  try {
    const context = await getServerAuthContext(request)
    assertAuthorized(context, 'project.write')
    const { projectId } = await params

    const body = (await request.json().catch(() => ({}))) as { userId?: unknown; note?: unknown }
    if (typeof body.userId !== 'string' || !body.userId.trim()) throw new Error('userId 不能为空')
    const userId = body.userId.trim()
    const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 300) : undefined

    const project = await prisma.developmentProject.findFirst({
      where: { id: projectId, tenantId: context.tenantId },
      select: { id: true, code: true, name: true },
    })
    if (!project) throw new Error('项目不存在或不属于当前租户')

    // 被指派人必须是本租户成员(防止跨租户/越权发通知)。
    const member = await prisma.membership.findFirst({
      where: { tenantId: context.tenantId, userId },
      select: { userId: true },
    })
    if (!member) throw new Error('被指派人不是当前租户成员')

    await new PrismaNotificationSink(prisma).notify({
      tenantId: context.tenantId,
      userId,
      type: 'project.assigned',
      title: `你被指派处理项目 ${project.code}`,
      body: note ?? `${project.name} 需要你跟进。`,
      entityType: 'DevelopmentProject',
      entityId: project.id,
      link: `/projects/${project.id}`,
    })

    await new PrismaAuditSink(prisma).record(
      auditEventFromContext(context, {
        action: 'project.assigned',
        entityType: 'DevelopmentProject',
        entityId: project.id,
        metadata: { assigneeId: userId, note },
      }),
    )

    return ok({ assigned: userId }, { status: 201 })
  } catch (error) {
    return failFromError(error, 'PROJECT_ASSIGN_FAILED', '指派失败', 400)
  }
}
