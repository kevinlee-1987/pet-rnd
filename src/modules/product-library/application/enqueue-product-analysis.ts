import type { AuditSink } from '@/infrastructure/audit/audit-event'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import type { JobRecordRepository } from '@/infrastructure/jobs/job-record-repository'
import type { JobQueue } from '@/infrastructure/queue/bullmq-job-queue'
import type { TenantJob } from '@/infrastructure/queue/job-contract'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import type { ProductAnalysisRepository } from '../domain/product-analysis'

export interface ProductAnalysisPayload extends Readonly<Record<string, unknown>> {
  sourceProductId: string
}

/**
 * 入队一次产品 AI 视觉解析。异步执行(视觉 Provider 抽象)。
 * 权限:source.manage(产品库属来源侧)。校验产品属于当前租户。
 */
export class EnqueueProductAnalysisUseCase {
  constructor(
    private readonly analysis: ProductAnalysisRepository,
    private readonly jobRecords: JobRecordRepository,
    private readonly queue: JobQueue,
    private readonly auditSink: AuditSink,
  ) {}

  async execute(
    context: AuthContext,
    sourceProductId: string,
  ): Promise<{ jobRecordId: string; queueJobId: string }> {
    assertAuthorized(context, 'source.manage')

    const id = sourceProductId.trim()
    if (!id) throw new Error('sourceProductId 不能为空')

    const product = await this.analysis.loadForAnalysis(context.tenantId, id)
    if (!product) throw new Error('来源产品不存在或不属于当前租户')

    const job: TenantJob<ProductAnalysisPayload> = {
      tenantId: context.tenantId,
      idempotencyKey: `analyze-product:${id}`,
      payload: { sourceProductId: id },
    }

    const jobRecord = await this.jobRecords.upsertQueuedJob('ai.analyze-product', job)
    const queueJobId = await this.queue.enqueue('ai.analyze-product', job)

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'product.analysis.enqueue',
        entityType: 'SourceProduct',
        entityId: id,
        metadata: { jobRecordId: jobRecord.id, queueJobId },
      }),
    )
    return { jobRecordId: jobRecord.id, queueJobId }
  }
}
