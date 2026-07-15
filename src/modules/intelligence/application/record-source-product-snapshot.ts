import type { AuditSink } from '@/infrastructure/audit/audit-event'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import type { BrandSourceRepository } from '../domain/brand-source'
import type { SourceProductPayload } from '../domain/source-adapter'
import type { RecordedSourceSnapshot, SourceProductRepository } from '../domain/source-product-repository'

export interface RecordSourceProductSnapshotInput {
  brandId: string
  product: SourceProductPayload
}

export class RecordSourceProductSnapshotUseCase {
  constructor(
    private readonly brands: BrandSourceRepository,
    private readonly sourceProducts: SourceProductRepository,
    private readonly auditSink: AuditSink,
  ) {}

  async execute(
    context: AuthContext,
    input: RecordSourceProductSnapshotInput,
  ): Promise<RecordedSourceSnapshot> {
    assertAuthorized(context, 'source.manage')

    const brand = await this.brands.findById(context.tenantId, input.brandId)
    if (!brand) throw new Error('品牌来源不存在或不属于当前租户')
    if (!brand.enabled) throw new Error('品牌来源已停用')

    const snapshot = await this.sourceProducts.recordSnapshot(context.tenantId, brand.id, input.product)

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'source.product.snapshot.record',
        entityType: 'SourceProduct',
        entityId: snapshot.sourceProductId,
        metadata: {
          brandId: brand.id,
          snapshotId: snapshot.snapshotId,
          contentHash: snapshot.contentHash,
        },
      }),
    )

    return snapshot
  }
}
