/** AI 调用记录契约。每次真实/mock AI 调用留痕,供成本追踪与合规审计。 */

import type { AiCapability } from './ai-provider'

export interface AiCallRecord {
  tenantId: string
  capability: AiCapability
  /** 厂商标识(如 openai/qwen/tripo/mock-*)。 */
  provider: string
  model: string
  promptVersion?: string
  /** 队列任务类型(ai.analyze-product / ai.generate-concept / ai.generate-3d-visual)。 */
  jobType?: string
  entityType?: string
  entityId?: string
  costEstimate?: string
  currency?: string
  success?: boolean
  actorId?: string
}

export interface AiCallLogSink {
  record(rec: AiCallRecord): Promise<void>
}

/** 把 provider:model 形式的复合模型串拆成 {provider, model};无冒号时 provider 回退为整串。 */
export function splitProviderModel(combined: string): { provider: string; model: string } {
  const i = combined.indexOf(':')
  if (i <= 0) return { provider: combined, model: combined }
  return { provider: combined.slice(0, i), model: combined.slice(i + 1) }
}
