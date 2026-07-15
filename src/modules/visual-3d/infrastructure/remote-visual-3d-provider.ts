import type { ObjectStorage } from '@/infrastructure/storage/object-storage'
import {
  create3DTask,
  poll3DTask,
  type ThreeDRuntime,
} from '@/modules/ai-providers/infrastructure/three-d-client'
import type {
  Visual3DGenerationRequest,
  Visual3DGenerationResult,
  Visual3DProvider,
  Visual3DRender,
} from '../domain/visual-3d'

const POLL_INTERVAL_MS = 5_000
const MAX_POLLS = 60 // ~5 分钟上限

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function downloadImage(url: string): Promise<{ body: Buffer; contentType: string } | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000), redirect: 'follow' })
    if (!res.ok) return null
    const type = res.headers.get('content-type') || 'image/png'
    const body = Buffer.from(await res.arrayBuffer())
    if (body.length === 0) return null
    return { body, contentType: type.startsWith('image/') ? type : 'image/png' }
  } catch {
    return null
  }
}

/**
 * 真实 3D 视觉 Provider（走能力绑定 three_d 的厂商，目前 tripo / meshy）。
 * 异步任务轮询完成后，把预览渲染图下载并上传到 ai-3d-concept/<id>/ 分区，产出视觉资产。
 * 仅视觉概念，不产出工程几何；生成的 glb 模型 URL 仅作追溯记录。
 */
export class RemoteVisual3DProvider implements Visual3DProvider {
  readonly provider: string

  constructor(
    private readonly runtime: ThreeDRuntime,
    private readonly storage: ObjectStorage,
    private readonly pollIntervalMs = POLL_INTERVAL_MS,
  ) {
    this.provider = `remote-3d:${runtime.provider}`
  }

  async generate(request: Visual3DGenerationRequest): Promise<Visual3DGenerationResult> {
    const prompt = request.prompt?.trim()
    if (!prompt) throw new Error('真实 3D 生成需要 prompt')

    const taskId = await create3DTask(this.runtime, prompt)

    let result = await poll3DTask(this.runtime, taskId)
    for (let attempt = 0; attempt < MAX_POLLS && (result.status === 'pending' || result.status === 'running'); attempt += 1) {
      await sleep(this.pollIntervalMs)
      result = await poll3DTask(this.runtime, taskId)
    }
    if (result.status !== 'success') {
      throw new Error(`3D 生成未成功（status=${result.status}）${result.error ? ': ' + result.error : ''}`)
    }

    // 预览图落到本租户 ai-3d-concept 分区；无预览图时 renders 为空（仅记录模型 URL）。
    const renders: Visual3DRender[] = []
    for (let i = 0; i < result.previewImageUrls.length; i += 1) {
      const img = await downloadImage(result.previewImageUrls[i])
      if (!img) continue
      const keySuffix = `ai-3d-concept/${request.visual3DId}/render-${i}.png`
      const stored = await this.storage.putObject({
        tenantId: request.tenantId,
        keySuffix,
        body: img.body,
        contentType: img.contentType,
        metadata: { purpose: 'ai-3d-concept', provider: this.provider },
      })
      renders.push({ angle: i === 0 ? 'preview' : `view-${i}`, storageKey: stored.key, mimeType: img.contentType })
    }

    return {
      provider: this.provider,
      model: this.runtime.model,
      modelVersion: result.modelUrl ? 'remote' : 'remote-nopreview',
      cost: result.cost ?? '0',
      currency: 'USD',
      renders,
      // 真实服务已带贴图模型，不再套用与工程材料解耦的视觉预设。
      materialPresets: [],
    }
  }
}
