import type {
  DesignAiProvider,
  GeneratedAsset,
  GenerationContext,
} from '../domain/provider'

/**
 * 本地开发用的 mock 设计 AI Provider。确定性输出，不调用外部模型、不上传真实字节。
 * generateConcept 返回若干「概念图」资产描述（由 worker 落库为 GENERATED 资产），
 * 用于打通 2D 创意工作台的异步链路与评审。
 */
export class MockDesignAiProvider implements DesignAiProvider {
  readonly provider = 'mock-design-ai'

  async analyzeReferences(context: GenerationContext): Promise<unknown> {
    return {
      provider: this.provider,
      promptVersion: context.promptVersion,
      referenceCount: context.references.length,
      summary: '风格线索：圆润体块、柔性材质、亲和配色（mock 分析）',
    }
  }

  async generateDirections(context: GenerationContext): Promise<unknown> {
    return {
      provider: this.provider,
      promptVersion: context.promptVersion,
      directions: ['轻量出行向', '居家舒适向', '高端礼盒向'],
    }
  }

  async generateConcept(context: GenerationContext): Promise<readonly GeneratedAsset[]> {
    return [1, 2].map((n) => ({
      providerAssetId: `concept-${context.promptVersion}-${n}`,
      mimeType: 'image/png',
      width: 1024,
      height: 1024,
      model: 'mock-design-v1',
      parameters: { promptVersion: context.promptVersion, variant: n, steps: 30 },
    }))
  }

  async editConcept(
    context: GenerationContext & { sourceAssetId: string },
  ): Promise<readonly GeneratedAsset[]> {
    return [
      {
        providerAssetId: `edit-${context.sourceAssetId}-${context.promptVersion}`,
        mimeType: 'image/png',
        width: 1024,
        height: 1024,
        model: 'mock-design-v1',
        parameters: { promptVersion: context.promptVersion, edited: true },
      },
    ]
  }
}
