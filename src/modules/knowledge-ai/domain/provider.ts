export type AssetReference = {
  assetId: string
  rightsStatus: 'REFERENCE_ONLY' | 'LICENSED' | 'USER_OWNED' | 'GENERATED' | 'UNKNOWN' | 'BLOCKED'
}

export interface GenerationContext {
  tenantId: string
  projectId?: string
  /** 挂载概念版本 ID。真实 provider 用它把生成字节上传到 concept-image/<id>/ 分区。 */
  conceptVersionId?: string
  /** 生图提示词。mock 忽略；真实 provider 用它驱动文生图。 */
  prompt?: string
  promptVersion: string
  references: readonly AssetReference[]
}

export interface GeneratedAsset {
  providerAssetId: string
  mimeType: string
  width?: number
  height?: number
  model: string
  parameters: Readonly<Record<string, string | number | boolean>>
}

export interface DesignAiProvider {
  readonly provider: string
  analyzeReferences(context: GenerationContext): Promise<unknown>
  generateDirections(context: GenerationContext): Promise<unknown>
  generateConcept(context: GenerationContext): Promise<readonly GeneratedAsset[]>
  editConcept(context: GenerationContext & { sourceAssetId: string }): Promise<readonly GeneratedAsset[]>
}

