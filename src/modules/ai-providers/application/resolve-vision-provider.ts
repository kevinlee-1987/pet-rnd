import type {
  ProductAnalysisResult,
  VisionAnalysisRequest,
  VisionProvider,
} from '@/modules/product-library/domain/product-analysis'
import { createVisionProvider } from '@/modules/product-library/infrastructure/create-vision-provider'
import type { AiProviderRepository } from '../domain/ai-provider'
import { analyzeVision } from '../infrastructure/official-llm-client'
import { assertModelApprovedForConfidentiality, DEFAULT_CONFIDENTIALITY } from '../domain/confidentiality'

/** 把「视觉解析能力绑定」包成一个 VisionProvider(每次调用现取绑定,走对应厂商官方接口)。 */
class BindingVisionProvider implements VisionProvider {
  readonly provider = 'ai-binding'
  constructor(
    private readonly resolved: { provider: string; model: string; apiKey: string; baseUrl: string | null },
  ) {}
  analyze(request: VisionAnalysisRequest): Promise<ProductAnalysisResult> {
    return analyzeVision(
      { provider: this.resolved.provider as never, model: this.resolved.model, apiKey: this.resolved.apiKey, baseUrl: this.resolved.baseUrl },
      request,
    )
  }
}

/**
 * 按租户解析视觉解析 Provider,优先级:
 *   1) 能力绑定 vision(已启用且有 key 的厂商)→ 走该厂商官方接口
 *   2) 环境变量 VISION_*(createVisionProvider)
 *   3) 确定性 Mock
 * worker 每次任务解析,配置改动即时生效、无需重启。
 */
export function createTenantVisionResolver(
  repo: AiProviderRepository,
): (tenantId: string) => Promise<VisionProvider> {
  return async (tenantId: string) => {
    const resolved = await repo.resolveCapability(tenantId, 'vision')
    if (resolved) {
      // 机密门禁:严格机密内容不得发往外部模型(默认内部,可用外部;STRICT 时仅本地)。
      assertModelApprovedForConfidentiality(DEFAULT_CONFIDENTIALITY, resolved.provider)
      return new BindingVisionProvider(resolved)
    }
    return createVisionProvider()
  }
}
