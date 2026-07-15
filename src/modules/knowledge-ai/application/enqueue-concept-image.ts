import type { AuditSink } from '@/infrastructure/audit/audit-event'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import type { JobRecordRepository } from '@/infrastructure/jobs/job-record-repository'
import type { JobQueue } from '@/infrastructure/queue/bullmq-job-queue'
import type { TenantJob } from '@/infrastructure/queue/job-contract'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import type { ConceptImageRepository } from '../domain/concept-image'

export interface EnqueueConceptImageInput {
  conceptVersionId: string
  prompt: string
  promptVersion?: string
}

export interface ConceptImagePayload extends Readonly<Record<string, unknown>> {
  conceptVersionId: string
  prompt: string
  promptVersion: string
  actorId: string
}

const DEFAULT_PROMPT_VERSION = 'concept-image/v1'

/**
 * 入队一次概念图生成。异步执行（DesignAiProvider 抽象）。
 * 权限：concept.generate。校验 ConceptVersion 属于当前租户。
 */
export class EnqueueConceptImageUseCase {
  constructor(
    private readonly images: ConceptImageRepository,
    private readonly jobRecords: JobRecordRepository,
    private readonly queue: JobQueue,
    private readonly auditSink: AuditSink,
  ) {}

  async execute(
    context: AuthContext,
    input: EnqueueConceptImageInput,
  ): Promise<{ jobRecordId: string; queueJobId: string; idempotencyKey: string }> {
    assertAuthorized(context, 'concept.generate')

    const conceptVersionId = input.conceptVersionId.trim()
    const prompt = input.prompt.trim()
    if (!conceptVersionId) throw new Error('conceptVersionId 不能为空')
    if (!prompt) throw new Error('提示词不能为空')

    const exists = await this.images.conceptVersionExists(context.tenantId, conceptVersionId)
    if (!exists) throw new Error('概念版本不存在或不属于当前租户')

    const promptVersion = input.promptVersion?.trim() || DEFAULT_PROMPT_VERSION
    const idempotencyKey = `concept-image:${conceptVersionId}:${prompt}`

    const job: TenantJob<ConceptImagePayload> = {
      tenantId: context.tenantId,
      idempotencyKey,
      payload: { conceptVersionId, prompt, promptVersion, actorId: context.userId },
    }

    const jobRecord = await this.jobRecords.upsertQueuedJob('ai.generate-concept', job)
    const queueJobId = await this.queue.enqueue('ai.generate-concept', job)

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'concept-image.enqueue',
        entityType: 'ConceptVersion',
        entityId: conceptVersionId,
        metadata: { promptVersion, jobRecordId: jobRecord.id, queueJobId },
      }),
    )

    return { jobRecordId: jobRecord.id, queueJobId, idempotencyKey }
  }
}
