import type { AuthContext } from '../domain/auth-context'
import { ForbiddenError, UnauthorizedError } from '../domain/auth-errors'
import type { MembershipDirectory, SessionReader } from '../domain/session'

/**
 * 把一次请求解析为可信的 AuthContext。
 *
 * 安全不变量：
 * - tenantId 只来自 MembershipDirectory（服务端 DB），永不来自客户端。
 * - 客户端可通过会话表达 requestedTenantId，但必须命中该用户的真实成员关系，
 *   否则视为越权（ForbiddenError）。伪造的 tenant 无法据此获得任何访问。
 * - 无有效会话 → UnauthorizedError(401)；有会话但无任何成员关系 → ForbiddenError(403)。
 */
export class AuthContextResolver {
  constructor(
    private readonly sessions: SessionReader,
    private readonly memberships: MembershipDirectory,
  ) {}

  async resolve(request: Request): Promise<AuthContext> {
    const session = await this.sessions.read(request)
    if (!session) throw new UnauthorizedError('缺少有效会话')

    const records = await this.memberships.listForUser(session.userId)
    if (records.length === 0) throw new ForbiddenError('用户不属于任何租户')

    if (session.requestedTenantId) {
      const selected = records.find((record) => record.tenantId === session.requestedTenantId)
      if (!selected) throw new ForbiddenError('用户不属于请求的租户')
      return { tenantId: selected.tenantId, userId: session.userId, role: selected.role }
    }

    const [primary] = records
    return { tenantId: primary.tenantId, userId: session.userId, role: primary.role }
  }
}
