import type { AuditSink } from '@/infrastructure/audit/audit-event'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import type { JobRecordRepository } from '@/infrastructure/jobs/job-record-repository'
import type { JobQueue } from '@/infrastructure/queue/bullmq-job-queue'
import type { TenantJob } from '@/infrastructure/queue/job-contract'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import type { Visual3DRepository } from '../domain/visual-3d'

export interface EnqueueVisual3DInput {
  conceptVersionId: string
  prompt: string
  promptVersion?: string
  params?: Readonly<Record<string, unknown>>
}

export interface Visual3DGeneratePayload extends Readonly<Record<string, unknown>> {
  visual3DId: string
  conceptVersionId: string
  prompt: string
  promptVersion: string
  params?: Readonly<Record<string, unknown>>
}

const DEFAULT_PROMPT_VERSION = 'visual-3d/v1'

/**
 * 入队一次 3D 视觉生成。生成异步执行（AI Provider 抽象），产物仅为视觉资产。
 * 权限：concept.generate（与创意工作台一致）。校验 ConceptVersion 属于当前租户。
 */
export class EnqueueVisual3DGenerationUseCase {
  constructor(
    private readonly visuals: Visual3DRepository,
    private readonly jobRecords: JobRecordRepository,
    private readonly queue: JobQueue,
    private readonly auditSink: AuditSink,
  ) {}

  async execute(
    context: AuthContext,
    input: EnqueueVisual3DInput,
  ): Promise<{ visual3DId: string; jobRecordId: string; queueJobId: string }> {
    assertAuthorized(context, 'concept.generate')

    const conceptVersionId = input.conceptVersionId.trim()
    const prompt = input.prompt.trim()
    if (!conceptVersionId) throw new Error('conceptVersionId 不能为空')
    if (!prompt) throw new Error('提示词不能为空')

    const exists = await this.visuals.conceptVersionExists(context.tenantId, conceptVersionId)
    if (!exists) throw new Error('概念版本不存在或不属于当前租户')

    const promptVersion = input.promptVersion?.trim() || DEFAULT_PROMPT_VERSION

    const created = await this.visuals.create(context.tenantId, {
      conceptVersionId,
      prompt,
      promptVersion,
      params: input.params,
      actorId: context.userId,
    })

    const job: TenantJob<Visual3DGeneratePayload> = {
      tenantId: context.tenantId,
      idempotencyKey: `visual-3d:${created.id}`,
      payload: {
        visual3DId: created.id,
        conceptVersionId,
        prompt,
        promptVersion,
        params: input.params,
      },
    }

    const jobRecord = await this.jobRecords.upsertQueuedJob('ai.generate-3d-visual', job)
    const queueJobId = await this.queue.enqueue('ai.generate-3d-visual', job)

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'visual-3d.enqueue',
        entityType: 'Visual3DConcept',
        entityId: created.id,
        metadata: { conceptVersionId, promptVersion, jobRecordId: jobRecord.id, queueJobId },
      }),
    )

    return { visual3DId: created.id, jobRecordId: jobRecord.id, queueJobId }
  }
}
