import type { ObjectStorage } from '@/infrastructure/storage/object-storage'
import type { DesignAiProvider } from '@/modules/knowledge-ai/domain/provider'
import { MockDesignAiProvider } from '@/modules/knowledge-ai/infrastructure/mock-design-ai-provider'
import { RemoteDesignAiProvider } from '@/modules/knowledge-ai/infrastructure/remote-design-ai-provider'
import type { AiProviderRepository } from '../domain/ai-provider'
import { assertModelApprovedForConfidentiality, DEFAULT_CONFIDENTIALITY } from '../domain/confidentiality'

/**
 * 按租户解析概念生图 Provider，优先级：
 *   1) 能力绑定 image（已启用且有 key 的厂商）→ RemoteDesignAiProvider（真实生图 + 上传字节）
 *   2) 无绑定 → MockDesignAiProvider（确定性占位，不出真图）
 * worker 每次任务解析，配置改动即时生效、无需重启。
 */
export function createTenantImageResolver(
  repo: AiProviderRepository,
  storage: ObjectStorage,
): (tenantId: string) => Promise<DesignAiProvider> {
  return async (tenantId: string) => {
    const resolved = await repo.resolveCapability(tenantId, 'image')
    if (resolved) {
      assertModelApprovedForConfidentiality(DEFAULT_CONFIDENTIALITY, resolved.provider)
      return new RemoteDesignAiProvider(
        { provider: resolved.provider, model: resolved.model, apiKey: resolved.apiKey, baseUrl: resolved.baseUrl },
        storage,
      )
    }
    return new MockDesignAiProvider()
  }
}
