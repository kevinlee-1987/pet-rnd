import { describe, expect, it } from 'vitest'
import { aggregateSourceEvidence, type SourceEvidenceItem } from '@/modules/intelligence/domain/source-evidence'

describe('来源证据聚合', () => {
  const items: SourceEvidenceItem[] = [
    { sourceProductId: 'p1', snapshotCount: 2, hasImages: true, latestObservedAt: new Date('2026-07-01') },
    { sourceProductId: 'p2', snapshotCount: 1, hasImages: false, latestObservedAt: new Date('2026-07-10') },
    { sourceProductId: 'p3', snapshotCount: 3, hasImages: true, latestObservedAt: new Date('2026-07-05') },
  ]

  it('聚合产品数/快照数/含图数/最新观察时间', () => {
    const s = aggregateSourceEvidence(items)
    expect(s.productCount).toBe(3)
    expect(s.snapshotCount).toBe(6)
    expect(s.withImages).toBe(2)
    expect(s.latestObservedAt).toEqual(new Date('2026-07-10'))
    expect(s.rightsStatus).toBe('REFERENCE_ONLY')
  })

  it('空集合返回零摘要,权利状态仍固定', () => {
    const s = aggregateSourceEvidence([])
    expect(s).toMatchObject({ productCount: 0, snapshotCount: 0, withImages: 0, latestObservedAt: null, rightsStatus: 'REFERENCE_ONLY' })
  })
})
