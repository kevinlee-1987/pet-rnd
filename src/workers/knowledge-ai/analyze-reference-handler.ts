import type { AuditSink } from '@/infrastructure/audit/audit-event'
import type { DesignAiProvider } from '@/modules/knowledge-ai/domain/provider'
import type { AiCallLogSink } from '@/modules/ai-providers/domain/ai-call-log'
import { splitProviderModel } from '@/modules/ai-providers/domain/ai-call-log'
import type { JobHandler, WorkerJob } from '../job-handler'

export interface AnalyzeReferenceHandlerDependencies {
  /** 复用概念生图能力的 Provider(绑定 image 的真实厂商 > mock)。 */
  resolveProvider: (tenantId: string) => Promise<DesignAiProvider>
  auditSink?: AuditSink
  aiCallLog?: AiCallLogSink
}

interface AnalyzeReferencePayload {
  referenceAssetIds: string[]
  promptVersion: string
  actorId: string
  conceptVersionId?: string
}

function parsePayload(payload: Readonly<Record<string, unknown>>): AnalyzeReferencePayload {
  const ids = payload.referenceAssetIds
  if (!Array.isArray(ids) || ids.length === 0) throw new Error('任务字段 referenceAssetIds 不能为空')
  const referenceAssetIds = ids.filter((i): i is string => typeof i === 'string' && i.trim().length > 0)
  if (referenceAssetIds.length === 0) throw new Error('referenceAssetIds 无有效项')
  return {
    referenceAssetIds,
    promptVersion: typeof payload.promptVersion === 'string' && payload.promptVersion.trim() ? payload.promptVersion.trim() : 'reference/v1',
    actorId: typeof payload.actorId === 'string' ? payload.actorId : '',
    conceptVersionId: typeof payload.conceptVersionId === 'string' ? payload.conceptVersionId : undefined,
  }
}

/**
 * ai.analyze-reference:分析一组参考素材(外部灵感,REFERENCE_ONLY)提炼风格线索。
 * 复用 DesignAiProvider.analyzeReferences;结果落审计 + AI 调用记录(不作工程/法律结论)。
 */
export class AnalyzeReferenceHandler implements JobHandler {
  constructor(private readonly dependencies: AnalyzeReferenceHandlerDependencies) {}

  async handle(job: WorkerJob): Promise<{ analyzed: number; summary: unknown }> {
    const payload = parsePayload(job.data.payload)
    const tenantId = job.data.tenantId

    const provider = await this.dependencies.resolveProvider(tenantId)
    const summary = await provider.analyzeReferences({
      tenantId,
      promptVersion: payload.promptVersion,
      conceptVersionId: payload.conceptVersionId,
      // 外部参考素材一律 REFERENCE_ONLY。
      references: payload.referenceAssetIds.map((assetId) => ({ assetId, rightsStatus: 'REFERENCE_ONLY' as const })),
    })

    const pm = splitProviderModel(provider.provider)
    await this.dependencies.aiCallLog?.record({
      tenantId,
      capability: 'image',
      provider: pm.provider,
      model: pm.model,
      promptVersion: payload.promptVersion,
      jobType: 'ai.analyze-reference',
      entityType: 'ReferenceAnalysis',
      entityId: payload.conceptVersionId,
      actorId: payload.actorId,
    })

    await this.dependencies.auditSink?.record({
      tenantId,
      action: 'reference.analyzed',
      entityType: 'ReferenceAnalysis',
      entityId: payload.conceptVersionId ?? payload.referenceAssetIds[0],
      metadata: { referenceCount: payload.referenceAssetIds.length, promptVersion: payload.promptVersion },
      occurredAt: new Date(),
    })

    return { analyzed: payload.referenceAssetIds.length, summary }
  }
}
