import type { VisionProvider } from '../domain/product-analysis'
import { MockVisionProvider } from './mock-vision-provider'
import { RemoteVisionProvider } from './remote-vision-provider'

/**
 * 选择视觉解析 Provider:
 * - 配了 VISION_API_KEY(+ VISION_BASE_URL / VISION_MODEL)→ 用真实模型(OpenAI 兼容,含 Qwen-VL / GPT-4o)。
 * - 否则回退到确定性 Mock,行为不变。
 */
export function createVisionProvider(): VisionProvider {
  const apiKey = process.env.VISION_API_KEY?.trim()
  const baseUrl = process.env.VISION_BASE_URL?.trim()
  const model = process.env.VISION_MODEL?.trim()

  if (apiKey && baseUrl && model) {
    return new RemoteVisionProvider({ apiKey, baseUrl, model })
  }
  return new MockVisionProvider()
}
