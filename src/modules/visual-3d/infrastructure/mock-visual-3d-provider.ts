import { assertTenantStorageKey, tenantStorageKey } from '@/infrastructure/storage/tenant-key'
import type {
  Visual3DGenerationRequest,
  Visual3DGenerationResult,
  Visual3DMaterialPreset,
  Visual3DProvider,
  Visual3DRender,
} from '../domain/visual-3d'

const ANGLES = ['front', 'back', 'left', 'top'] as const

// 视觉材质预设：纯观感，命名刻意与工程材料库脱钩（避免被误当选材依据）。
const MATERIAL_PRESETS: readonly Visual3DMaterialPreset[] = [
  { name: 'preset-matte-graphite', finish: 'matte', color: '#3a3a3a' },
  { name: 'preset-soft-sand', finish: 'satin', color: '#d8c9a8' },
  { name: 'preset-clean-white', finish: 'glossy', color: '#f4f4f4' },
]

/**
 * 本地开发用的 mock 3D 视觉 Provider。确定性输出，不调用外部模型、不上传真实字节，
 * 只产出多角度渲染的存储 key（走 ai-3d-concept 分区）和视觉材质预设，用于打通异步链路与评审。
 */
export class MockVisual3DProvider implements Visual3DProvider {
  readonly provider = 'mock-visual-3d'

  async generate(request: Visual3DGenerationRequest): Promise<Visual3DGenerationResult> {
    const renders: Visual3DRender[] = ANGLES.map((angle) => {
      const storageKey = tenantStorageKey(
        request.tenantId,
        `ai-3d-concept/${request.visual3DId}/angle-${angle}.png`,
      )
      // 二次确认 key 属于本租户且合法（分区隔离）。
      assertTenantStorageKey(request.tenantId, storageKey)
      return { angle, storageKey, mimeType: 'image/png' }
    })

    return {
      provider: this.provider,
      model: 'mock-3d-v1',
      modelVersion: '2026.07',
      cost: '0.0200',
      currency: 'USD',
      renders,
      materialPresets: [...MATERIAL_PRESETS],
    }
  }
}
