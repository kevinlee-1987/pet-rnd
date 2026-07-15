import type { ObjectStorage } from '@/infrastructure/storage/object-storage'
import type { Visual3DProvider } from '@/modules/visual-3d/domain/visual-3d'
import { MockVisual3DProvider } from '@/modules/visual-3d/infrastructure/mock-visual-3d-provider'
import { RemoteVisual3DProvider } from '@/modules/visual-3d/infrastructure/remote-visual-3d-provider'
import type { AiProviderRepository } from '../domain/ai-provider'
import { assertModelApprovedForConfidentiality, DEFAULT_CONFIDENTIALITY } from '../domain/confidentiality'

/**
 * 按租户解析 3D 视觉 Provider，优先级：
 *   1) 能力绑定 three_d（已启用且有 key 的厂商，tripo/meshy）→ RemoteVisual3DProvider（真实生成 + 上传预览）
 *   2) 无绑定 → MockVisual3DProvider（确定性占位，不出真模型）
 * worker 每次任务解析，配置改动即时生效、无需重启。
 */
export function createTenant3DResolver(
  repo: AiProviderRepository,
  storage: ObjectStorage,
): (tenantId: string) => Promise<Visual3DProvider> {
  return async (tenantId: string) => {
    const resolved = await repo.resolveCapability(tenantId, 'three_d')
    if (resolved) {
      assertModelApprovedForConfidentiality(DEFAULT_CONFIDENTIALITY, resolved.provider)
      return new RemoteVisual3DProvider(
        { provider: resolved.provider, model: resolved.model, apiKey: resolved.apiKey, baseUrl: resolved.baseUrl },
        storage,
      )
    }
    return new MockVisual3DProvider()
  }
}
