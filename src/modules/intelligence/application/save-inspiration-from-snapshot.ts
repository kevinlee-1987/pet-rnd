import type { AuditSink } from '@/infrastructure/audit/audit-event'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import {
  EXTERNAL_REFERENCE_RIGHTS,
  type InspirationRepository,
  type SavedInspiration,
} from '../domain/inspiration'

export interface SaveInspirationInput {
  snapshotId: string
  note?: string
}

export class SaveInspirationFromSnapshotUseCase {
  constructor(
    private readonly inspirations: InspirationRepository,
    private readonly auditSink: AuditSink,
  ) {}

  async execute(context: AuthContext, input: SaveInspirationInput): Promise<SavedInspiration> {
    assertAuthorized(context, 'inspiration.write')

    if (!input.snapshotId.trim()) throw new Error('快照 ID 不能为空')

    const saved = await this.inspirations.saveFromSnapshot(context.tenantId, {
      snapshotId: input.snapshotId,
      note: input.note?.trim() ? input.note.trim() : undefined,
      // 权利状态由用例强制写死，绝不来自客户端输入。
      rightsStatus: EXTERNAL_REFERENCE_RIGHTS,
    })

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'inspiration.save-from-snapshot',
        entityType: 'InspirationItem',
        entityId: saved.inspirationId,
        metadata: {
          snapshotId: input.snapshotId,
          sourceProductId: saved.sourceProductId,
          assetId: saved.assetId,
          rightsStatus: EXTERNAL_REFERENCE_RIGHTS,
        },
      }),
    )

    return saved
  }
}
