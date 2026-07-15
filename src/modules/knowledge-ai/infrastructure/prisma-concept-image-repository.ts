import type { Prisma, PrismaClient } from '@prisma/client'
import { tenantStorageKey, assertTenantStorageKey } from '@/infrastructure/storage/tenant-key'
import {
  CONCEPT_IMAGE_ASSET_TYPE,
  CONCEPT_IMAGE_PURPOSE,
  type ConceptImageRepository,
  type ConceptImageView,
  type GeneratedConceptImage,
} from '../domain/concept-image'

export class PrismaConceptImageRepository implements ConceptImageRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async conceptVersionExists(tenantId: string, conceptVersionId: string): Promise<boolean> {
    const row = await this.prisma.conceptVersion.findFirst({
      where: { id: conceptVersionId, tenantId },
      select: { id: true },
    })
    return row !== null
  }

  async saveGeneratedImage(
    tenantId: string,
    conceptVersionId: string,
    image: GeneratedConceptImage,
    actorId: string,
  ): Promise<{ assetId: string }> {
    const storageKey = tenantStorageKey(
      tenantId,
      `concept-image/${conceptVersionId}/${image.providerAssetId}.png`,
    )
    assertTenantStorageKey(tenantId, storageKey)

    return this.prisma.$transaction(async (transaction) => {
      // 事务内校验 ConceptVersion 归属，防止跨租户挂载。
      const conceptVersion = await transaction.conceptVersion.findFirst({
        where: { id: conceptVersionId, tenantId },
        select: { id: true },
      })
      if (!conceptVersion) throw new Error('概念版本不存在或不属于当前租户')

      const asset = await transaction.asset.create({
        data: {
          tenantId,
          assetType: CONCEPT_IMAGE_ASSET_TYPE,
          rightsStatus: 'GENERATED',
          storageKey,
          metadata: {
            providerAssetId: image.providerAssetId,
            model: image.model,
            promptVersion: image.promptVersion,
            parameters: image.parameters,
            actorId,
          } as Prisma.InputJsonObject,
        },
        select: { id: true },
      })

      await transaction.conceptAsset.create({
        data: {
          conceptVersionId,
          assetId: asset.id,
          purpose: CONCEPT_IMAGE_PURPOSE,
        },
      })

      return { assetId: asset.id }
    })
  }

  async listByConceptVersion(tenantId: string, conceptVersionId: string): Promise<ConceptImageView[]> {
    const rows = await this.prisma.conceptAsset.findMany({
      where: {
        conceptVersionId,
        purpose: CONCEPT_IMAGE_PURPOSE,
        asset: { tenantId },
      },
      orderBy: { asset: { createdAt: 'desc' } },
      select: {
        asset: {
          select: { id: true, storageKey: true, rightsStatus: true, metadata: true, createdAt: true },
        },
      },
    })

    return rows.map((row) => {
      const metadata = row.asset.metadata
      const model =
        metadata && typeof metadata === 'object' && !Array.isArray(metadata)
          ? String((metadata as Record<string, unknown>).model ?? '')
          : ''
      return {
        assetId: row.asset.id,
        storageKey: row.asset.storageKey,
        rightsStatus: row.asset.rightsStatus,
        model: model || null,
        createdAt: row.asset.createdAt,
      }
    })
  }
}
