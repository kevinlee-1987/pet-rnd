import type { Prisma, PrismaClient } from '@prisma/client'
import { stableHash } from '@/domain/shared/stable-hash'
import type { SourceProductPayload } from '../domain/source-adapter'
import type { RecordedSourceSnapshot, SourceProductRepository } from '../domain/source-product-repository'

function sourceSnapshotHash(payload: SourceProductPayload): string {
  return stableHash({
    canonicalUrl: payload.canonicalUrl,
    title: payload.title,
    description: payload.description,
    price: payload.price,
    imageUrls: payload.imageUrls,
    raw: payload.raw,
  })
}

export class PrismaSourceProductRepository implements SourceProductRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async recordSnapshot(
    tenantId: string,
    brandId: string,
    payload: SourceProductPayload,
  ): Promise<RecordedSourceSnapshot> {
    const contentHash = sourceSnapshotHash(payload)

    return this.prisma.$transaction(async (transaction) => {
      const sourceProduct = await transaction.sourceProduct.upsert({
        where: {
          tenantId_brandId_externalId: {
            tenantId,
            brandId,
            externalId: payload.externalId,
          },
        },
        create: {
          tenantId,
          brandId,
          externalId: payload.externalId,
          canonicalUrl: payload.canonicalUrl,
          firstSeenAt: payload.observedAt,
          lastSeenAt: payload.observedAt,
        },
        update: {
          canonicalUrl: payload.canonicalUrl,
          lastSeenAt: payload.observedAt,
        },
        select: { id: true },
      })

      const snapshot = await transaction.sourceProductSnapshot.upsert({
        where: {
          sourceProductId_contentHash: {
            sourceProductId: sourceProduct.id,
            contentHash,
          },
        },
        create: {
          tenantId,
          sourceProductId: sourceProduct.id,
          title: payload.title,
          description: payload.description,
          price: payload.price?.amount,
          currency: payload.price?.currency,
          payload: payload.raw as Prisma.InputJsonValue,
          contentHash,
          observedAt: payload.observedAt,
        },
        update: {},
        select: { id: true },
      })

      return {
        sourceProductId: sourceProduct.id,
        snapshotId: snapshot.id,
        contentHash,
      }
    })
  }
}
