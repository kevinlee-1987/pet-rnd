import type { Prisma, PrismaClient } from '@prisma/client'
import type {
  InspirationRepository,
  InspirationSummary,
  SaveInspirationFromSnapshotInput,
  SavedInspiration,
} from '../domain/inspiration'

export class PrismaInspirationRepository implements InspirationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async saveFromSnapshot(
    tenantId: string,
    input: SaveInspirationFromSnapshotInput,
  ): Promise<SavedInspiration> {
    return this.prisma.$transaction(async (transaction) => {
      // 强制按租户过滤：跨租户快照 ID 查不到，直接拒绝。
      const snapshot = await transaction.sourceProductSnapshot.findFirst({
        where: { id: input.snapshotId, tenantId },
        select: {
          title: true,
          contentHash: true,
          sourceProduct: {
            select: {
              id: true,
              canonicalUrl: true,
              brand: { select: { name: true } },
            },
          },
        },
      })
      if (!snapshot) throw new Error('来源快照不存在或不属于当前租户')

      const inspiration = await transaction.inspirationItem.create({
        data: {
          tenantId,
          sourceProductId: snapshot.sourceProduct.id,
          title: snapshot.title,
          note: input.note,
        },
        select: { id: true },
      })

      // 外部来源引用固定为 REFERENCE_ONLY，保留来源页与品牌归属，绝不标记为企业自有。
      const asset = await transaction.asset.create({
        data: {
          tenantId,
          assetType: 'EXTERNAL_REFERENCE',
          rightsStatus: input.rightsStatus,
          sourcePageUrl: snapshot.sourceProduct.canonicalUrl,
          attribution: snapshot.sourceProduct.brand.name,
          metadata: {
            snapshotId: input.snapshotId,
            contentHash: snapshot.contentHash,
          } satisfies Prisma.InputJsonObject,
        },
        select: { id: true },
      })

      await transaction.inspirationAsset.create({
        data: {
          inspirationId: inspiration.id,
          assetId: asset.id,
          position: 0,
        },
      })

      return {
        inspirationId: inspiration.id,
        sourceProductId: snapshot.sourceProduct.id,
        assetId: asset.id,
      }
    })
  }

  async listByTenant(tenantId: string, limit: number): Promise<InspirationSummary[]> {
    const items = await this.prisma.inspirationItem.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        title: true,
        note: true,
        sourceProductId: true,
        createdAt: true,
        sourceProduct: {
          select: {
            canonicalUrl: true,
            brand: { select: { name: true } },
            snapshots: { orderBy: { observedAt: 'desc' }, take: 1, select: { payload: true } },
          },
        },
        assets: {
          take: 1,
          select: { asset: { select: { rightsStatus: true } } },
        },
        _count: { select: { assets: true } },
      },
    })

    const firstImage = (payload: unknown): string | null => {
      if (payload && typeof payload === 'object' && 'imageUrls' in payload) {
        const imgs = (payload as { imageUrls?: unknown }).imageUrls
        if (Array.isArray(imgs) && typeof imgs[0] === 'string' && imgs[0]) return imgs[0]
      }
      return null
    }

    return items.map((item) => ({
      id: item.id,
      title: item.title,
      note: item.note,
      sourceProductId: item.sourceProductId,
      sourceUrl: item.sourceProduct?.canonicalUrl ?? null,
      brandName: item.sourceProduct?.brand.name ?? null,
      imageUrl: firstImage(item.sourceProduct?.snapshots[0]?.payload),
      rightsStatus: item.assets[0]?.asset.rightsStatus ?? null,
      assetCount: item._count.assets,
      createdAt: item.createdAt,
    }))
  }
}
