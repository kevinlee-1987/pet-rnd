/**
 * 来源证据聚合。把一个品牌来源下的产品/快照聚合成证据摘要,用于机会「为什么开发」的
 * 来源支撑与素材权利呈现。外部抓取素材一律 REFERENCE_ONLY。
 */

export interface SourceEvidenceItem {
  sourceProductId: string
  snapshotCount: number
  hasImages: boolean
  latestObservedAt: Date
}

export interface SourceEvidenceSummary {
  productCount: number
  snapshotCount: number
  /** 至少有一张图的产品数。 */
  withImages: number
  latestObservedAt: Date | null
  /** 外部来源素材权利状态固定为仅参考。 */
  rightsStatus: 'REFERENCE_ONLY'
}

export function aggregateSourceEvidence(items: readonly SourceEvidenceItem[]): SourceEvidenceSummary {
  let snapshotCount = 0
  let withImages = 0
  let latest: Date | null = null
  for (const it of items) {
    snapshotCount += it.snapshotCount
    if (it.hasImages) withImages += 1
    if (!latest || it.latestObservedAt > latest) latest = it.latestObservedAt
  }
  return {
    productCount: items.length,
    snapshotCount,
    withImages,
    latestObservedAt: latest,
    rightsStatus: 'REFERENCE_ONLY',
  }
}

export interface SourceEvidenceRepository {
  /** 汇总某品牌来源下的证据(跨其所有产品/快照),一律 tenantId 作用域。 */
  summarizeByBrand(tenantId: string, brandId: string): Promise<SourceEvidenceSummary>
}
