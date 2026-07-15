import type { AuditSink } from '@/infrastructure/audit/audit-event'
import type { Visual3DProvider, Visual3DRepository } from '@/modules/visual-3d/domain/visual-3d'
import type { Visual3DGeneratePayload } from '@/modules/visual-3d/application/enqueue-visual-3d-generation'
import type { AiCallLogSink } from '@/modules/ai-providers/domain/ai-call-log'
import { splitProviderModel } from '@/modules/ai-providers/domain/ai-call-log'
import type { JobHandler, WorkerJob } from '../job-handler'

export interface Visual3DHandlerDependencies {
  visuals: Visual3DRepository
  /** 按租户解析 Provider（绑定 three_d 的真实厂商 > mock），每任务解析，配置改动即时生效。 */
  resolveProvider: (tenantId: string) => Promise<Visual3DProvider>
  auditSink?: AuditSink
  aiCallLog?: AiCallLogSink
}

function parsePayload(payload: Readonly<Record<string, unknown>>): Visual3DGeneratePayload {
  const visual3DId = payload.visual3DId
  const conceptVersionId = payload.conceptVersionId
  const prompt = payload.prompt
  const promptVersion = payload.promptVersion
  if (typeof visual3DId !== 'string' || !visual3DId.trim()) throw new Error('任务字段 visual3DId 不能为空')
  if (typeof conceptVersionId !== 'string' || !conceptVersionId.trim()) {
    throw new Error('任务字段 conceptVersionId 不能为空')
  }
  if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('任务字段 prompt 不能为空')
  if (typeof promptVersion !== 'string' || !promptVersion.trim()) {
    throw new Error('任务字段 promptVersion 不能为空')
  }
  return {
    visual3DId,
    conceptVersionId,
    prompt,
    promptVersion,
    params: (payload.params as Readonly<Record<string, unknown>>) ?? undefined,
  }
}

export class Visual3DGenerateHandler implements JobHandler {
  constructor(private readonly dependencies: Visual3DHandlerDependencies) {}

  async handle(job: WorkerJob): Promise<{ visual3DId: string; status: 'READY'; renderCount: number }> {
    const payload = parsePayload(job.data.payload)
    const tenantId = job.data.tenantId

    await this.dependencies.visuals.markGenerating(tenantId, payload.visual3DId)

    try {
      const provider = await this.dependencies.resolveProvider(tenantId)
      const result = await provider.generate({
        tenantId,
        visual3DId: payload.visual3DId,
        conceptVersionId: payload.conceptVersionId,
        prompt: payload.prompt,
        promptVersion: payload.promptVersion,
        params: payload.params,
      })

      await this.dependencies.visuals.markReady(tenantId, payload.visual3DId, {
        provider: result.provider,
        model: result.model,
        modelVersion: result.modelVersion,
        cost: result.cost,
        currency: result.currency,
        renders: result.renders,
        materialPresets: result.materialPresets,
      })

      const pm = splitProviderModel(result.provider)
      await this.dependencies.aiCallLog?.record({
        tenantId,
        capability: 'three_d',
        provider: pm.provider,
        model: result.model,
        jobType: 'ai.generate-3d-visual',
        entityType: 'Visual3DConcept',
        entityId: payload.visual3DId,
        costEstimate: result.cost,
        currency: result.currency,
      })

      await this.dependencies.auditSink?.record({
        tenantId,
        action: 'visual-3d.generated',
        entityType: 'Visual3DConcept',
        entityId: payload.visual3DId,
        metadata: {
          provider: result.provider,
          model: result.model,
          renderCount: result.renders.length,
          cost: result.cost,
        },
        occurredAt: new Date(),
      })

      return { visual3DId: payload.visual3DId, status: 'READY', renderCount: result.renders.length }
    } catch (error) {
      const message = error instanceof Error ? error.message : '3D 视觉生成失败'
      await this.dependencies.visuals.markFailed(tenantId, payload.visual3DId, message)
      throw error
    }
  }
}
