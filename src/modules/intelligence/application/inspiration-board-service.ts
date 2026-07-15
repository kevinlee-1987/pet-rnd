import type { AuditSink } from '@/infrastructure/audit/audit-event'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import type { InspirationBoardRepository } from '../domain/inspiration-board'

export interface CreateBoardInput {
  name: string
  note?: string
}

/**
 * 灵感板应用服务。所有写操作要求 inspiration.write 能力并写审计。
 * 租户归属由仓储逐操作强制校验，服务层不接受任何跨租户捷径。
 */
export class InspirationBoardService {
  constructor(
    private readonly boards: InspirationBoardRepository,
    private readonly auditSink: AuditSink,
  ) {}

  async create(context: AuthContext, input: CreateBoardInput): Promise<{ boardId: string }> {
    assertAuthorized(context, 'inspiration.write')
    const name = input.name.trim()
    if (!name) throw new Error('灵感板名称不能为空')

    const result = await this.boards.create(context.tenantId, {
      name,
      note: input.note?.trim() ? input.note.trim() : undefined,
    })

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'inspiration-board.create',
        entityType: 'InspirationBoard',
        entityId: result.boardId,
        metadata: { name },
      }),
    )
    return result
  }

  async addItem(context: AuthContext, boardId: string, inspirationId: string): Promise<void> {
    assertAuthorized(context, 'inspiration.write')
    if (!boardId.trim() || !inspirationId.trim()) throw new Error('灵感板与灵感 ID 均不能为空')

    await this.boards.addItem(context.tenantId, boardId, inspirationId)

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'inspiration-board.add-item',
        entityType: 'InspirationBoard',
        entityId: boardId,
        metadata: { inspirationId },
      }),
    )
  }

  async removeItem(context: AuthContext, boardId: string, inspirationId: string): Promise<void> {
    assertAuthorized(context, 'inspiration.write')
    if (!boardId.trim() || !inspirationId.trim()) throw new Error('灵感板与灵感 ID 均不能为空')

    await this.boards.removeItem(context.tenantId, boardId, inspirationId)

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'inspiration-board.remove-item',
        entityType: 'InspirationBoard',
        entityId: boardId,
        metadata: { inspirationId },
      }),
    )
  }
}
