/**
 * 概念图（2D AI 生图）领域契约。生成的概念图落库为 GENERATED 资产，
 * 通过 ConceptAsset 挂在 ConceptVersion 下（purpose=CONCEPT_IMAGE）。
 * 存储 key 走 concept-image 分区；AI 结果只作为可编辑建议，不是工程或法律结论。
 */

export interface GeneratedConceptImage {
  providerAssetId: string
  mimeType: string
  model: string
  promptVersion: string
  parameters: Readonly<Record<string, string | number | boolean>>
}

export interface ConceptImageView {
  assetId: string
  storageKey: string | null
  rightsStatus: string
  model: string | null
  createdAt: Date
}

export interface ConceptImageRepository {
  conceptVersionExists(tenantId: string, conceptVersionId: string): Promise<boolean>
  saveGeneratedImage(
    tenantId: string,
    conceptVersionId: string,
    image: GeneratedConceptImage,
    actorId: string,
  ): Promise<{ assetId: string }>
  listByConceptVersion(tenantId: string, conceptVersionId: string): Promise<ConceptImageView[]>
}

export const CONCEPT_IMAGE_PURPOSE = 'CONCEPT_IMAGE'
export const CONCEPT_IMAGE_ASSET_TYPE = 'AI_CONCEPT_IMAGE'
