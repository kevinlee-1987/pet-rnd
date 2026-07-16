import { prisma } from '@/infrastructure/prisma/client'
import { failFromError, getServerAuthContext } from '../_shared/auth'
import { ok } from '../_shared/json'

export const dynamic = 'force-dynamic'

/** 列出当前租户成员(供指派/提醒选人)。任意已认证成员可读。 */
export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const rows = await prisma.membership.findMany({
      where: { tenantId: context.tenantId },
      orderBy: { role: 'asc' },
      select: { userId: true, role: true, user: { select: { name: true, email: true } } },
    })
    return ok({
      members: rows.map((m) => ({
        userId: m.userId,
        role: m.role,
        name: m.user.name ?? m.user.email,
        email: m.user.email,
        isSelf: m.userId === context.userId,
      })),
    })
  } catch (error) {
    return failFromError(error, 'MEMBERS_READ_FAILED', '成员读取失败')
  }
}
