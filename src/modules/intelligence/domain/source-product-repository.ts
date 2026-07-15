import type { SourceProductPayload } from './source-adapter'

export interface RecordedSourceSnapshot {
  sourceProductId: string
  snapshotId: string
  contentHash: string
}

export interface SourceProductRepository {
  recordSnapshot(tenantId: string, brandId: string, payload: SourceProductPayload): Promise<RecordedSourceSnapshot>
}
