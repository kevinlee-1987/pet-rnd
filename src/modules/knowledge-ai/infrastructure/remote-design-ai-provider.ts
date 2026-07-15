import type { ObjectStorage } from '@/infrastructure/storage/object-storage'
import { generateImage, type ProviderRuntime } from '@/modules/ai-providers/infrastructure/official-llm-client'
import type {
  DesignAiProvider,
  GeneratedAsset,
  GenerationContext,
} from '../domain/provider'

/**
 * 真实概念生图 Provider（走能力绑定 image 的厂商官方接口，目前支持 openai / gemini）。
 * 生成字节后上传到 concept-image/<conceptVersionId>/<providerAssetId>.png，
 * 与 PrismaConceptImageRepository.saveGeneratedImage 推导的 storageKey 一致，落库后可签名读回。
 */
export class RemoteDesignAiProvider implements DesignAiProvider {
  readonly provider = 'remote-design-ai'

  constructor(
    private readonly runtime: ProviderRuntime,
    private readonly storage: ObjectStorage,
    /** 每次入队生成几张，默认 2（与 mock 一致）。 */
    private readonly variants = 2,
  ) {}

  async analyzeReferences(context: GenerationContext): Promise<unknown> {
    return { provider: this.provider, promptVersion: context.promptVersion, referenceCount: context.references.length }
  }

  async generateDirections(context: GenerationContext): Promise<unknown> {
    return { provider: this.provider, promptVersion: context.promptVersion }
  }

  async generateConcept(context: GenerationContext): Promise<readonly GeneratedAsset[]> {
    const prompt = context.prompt?.trim()
    const conceptVersionId = context.conceptVersionId?.trim()
    if (!prompt) throw new Error('真实生图需要 prompt')
    if (!conceptVersionId) throw new Error('真实生图需要 conceptVersionId 以定位存储分区')

    const assets: GeneratedAsset[] = []
    for (let n = 1; n <= this.variants; n += 1) {
      const image = await generateImage(this.runtime, this.variants > 1 ? `${prompt}（变体 ${n}）` : prompt)
      // providerAssetId 必须与 repo 的 key 推导一致：repo 用 <providerAssetId>.png。
      const providerAssetId = `remote-${context.promptVersion}-${Date.now()}-${n}`.replace(/[^\w.-]/g, '_')
      await this.storage.putObject({
        tenantId: context.tenantId,
        keySuffix: `concept-image/${conceptVersionId}/${providerAssetId}.png`,
        body: Buffer.from(image.base64, 'base64'),
        contentType: image.mimeType,
        metadata: { purpose: 'concept-image', model: this.runtime.model },
      })
      assets.push({
        providerAssetId,
        mimeType: image.mimeType,
        width: 1024,
        height: 1024,
        model: `${this.runtime.provider}:${this.runtime.model}`,
        parameters: { promptVersion: context.promptVersion, variant: n },
      })
    }
    return assets
  }

  async editConcept(
    context: GenerationContext & { sourceAssetId: string },
  ): Promise<readonly GeneratedAsset[]> {
    // 编辑走同一生成路径（以提示词描述编辑意图），保持接口完整。
    return this.generateConcept(context)
  }
}
