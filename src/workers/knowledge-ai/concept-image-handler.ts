import type { AuditSink } from '@/infrastructure/audit/audit-event'
import type { ConceptImageRepository } from '@/modules/knowledge-ai/domain/concept-image'
import type { DesignAiProvider } from '@/modules/knowledge-ai/domain/provider'
import type { ConceptImagePayload } from '@/modules/knowledge-ai/application/enqueue-concept-image'
import type { JobHandler, WorkerJob } from '../job-handler'

export interface ConceptImageHandlerDependencies {
  images: ConceptImageRepository
  /** 按租户解析 Provider（绑定 image 的真实厂商 > mock），每任务解析，配置改动即时生效。 */
  resolveProvider: (tenantId: string) => Promise<DesignAiProvider>
  auditSink?: AuditSink
}

function parsePayload(payload: Readonly<Record<string, unknown>>): ConceptImagePayload {
  const conceptVersionId = payload.conceptVersionId
  const prompt = payload.prompt
  const promptVersion = payload.promptVersion
  const actorId = payload.actorId
  if (typeof conceptVersionId !== 'string' || !conceptVersionId.trim()) {
    throw new Error('任务字段 conceptVersionId 不能为空')
  }
  if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('任务字段 prompt 不能为空')
  if (typeof promptVersion !== 'string' || !promptVersion.trim()) {
    throw new Error('任务字段 promptVersion 不能为空')
  }
  return {
    conceptVersionId,
    prompt,
    promptVersion,
    actorId: typeof actorId === 'string' ? actorId : '',
  }
}

export class ConceptImageHandler implements JobHandler {
  constructor(private readonly dependencies: ConceptImageHandlerDependencies) {}

  async handle(job: WorkerJob): Promise<{ conceptVersionId: string; generated: number }> {
    const payload = parsePayload(job.data.payload)
    const tenantId = job.data.tenantId

    const provider = await this.dependencies.resolveProvider(tenantId)
    const generated = await provider.generateConcept({
      tenantId,
      conceptVersionId: payload.conceptVersionId,
      prompt: payload.prompt,
      promptVersion: payload.promptVersion,
      references: [],
    })

    const assetIds: string[] = []
    for (const asset of generated) {
      const saved = await this.dependencies.images.saveGeneratedImage(
        tenantId,
        payload.conceptVersionId,
        {
          providerAssetId: asset.providerAssetId,
          mimeType: asset.mimeType,
          model: asset.model,
          promptVersion: payload.promptVersion,
          parameters: asset.parameters,
        },
        payload.actorId,
      )
      assetIds.push(saved.assetId)
    }

    await this.dependencies.auditSink?.record({
      tenantId,
      action: 'concept-image.generated',
      entityType: 'ConceptVersion',
      entityId: payload.conceptVersionId,
      metadata: { generated: assetIds.length, assetIds, promptVersion: payload.promptVersion },
      occurredAt: new Date(),
    })

    return { conceptVersionId: payload.conceptVersionId, generated: assetIds.length }
  }
}
