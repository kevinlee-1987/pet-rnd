import type { PrismaClient } from '@prisma/client'
import {
  aggregateSourceEvidence,
  type SourceEvidenceItem,
  type SourceEvidenceRepository,
  type SourceEvidenceSummary,
} from '../domain/source-evidence'

/** 从快照 payload 判定是否含图(兼容归一 imageUrls 塞进 raw 的历史结构)。 */
function payloadHasImages(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false
  const p = payload as Record<string, unknown>
  const direct = Array.isArray(p.imageUrls) ? p.imageUrls : undefined
  if (direct && direct.length > 0) return true
  const raw = p.raw && typeof p.raw === 'object' ? (p.raw as Record<string, unknown>) : undefined
  const nested = raw && Array.isArray(raw.imageUrls) ? raw.imageUrls : undefined
  return !!nested && nested.length > 0
}

export class PrismaSourceEvidenceRepository implements SourceEvidenceRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async summarizeByBrand(tenantId: string, brandId: string): Promise<SourceEvidenceSummary> {
    const products = await this.prisma.sourceProduct.findMany({
      where: { tenantId, brandId },
      select: {
        id: true,
        snapshots: {
          select: { observedAt: true, payload: true },
          orderBy: { observedAt: 'desc' },
        },
      },
    })

    const items: SourceEvidenceItem[] = products.map((p) => ({
      sourceProductId: p.id,
      snapshotCount: p.snapshots.length,
      hasImages: p.snapshots.some((s) => payloadHasImages(s.payload)),
      latestObservedAt: p.snapshots[0]?.observedAt ?? new Date(0),
    }))

    return aggregateSourceEvidence(items)
  }
}
