import type { AuditSink } from '@/infrastructure/audit/audit-event'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import type { Visual3DRepository } from '../domain/visual-3d'

/** 在评审中把某个 3D 视觉概念标记为选中方向（同一 ConceptVersion 内互斥）。 */
export class SelectVisual3DUseCase {
  constructor(
    private readonly visuals: Visual3DRepository,
    private readonly auditSink: AuditSink,
  ) {}

  async execute(context: AuthContext, visual3DId: string): Promise<void> {
    assertAuthorized(context, 'concept.generate')
    if (!visual3DId.trim()) throw new Error('visual3DId 不能为空')

    await this.visuals.setSelected(context.tenantId, visual3DId)

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'visual-3d.select',
        entityType: 'Visual3DConcept',
        entityId: visual3DId,
      }),
    )
  }
}
