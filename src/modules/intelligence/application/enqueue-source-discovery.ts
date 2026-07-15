import type { AuditSink } from '@/infrastructure/audit/audit-event'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import type { JobRecordRepository } from '@/infrastructure/jobs/job-record-repository'
import type { JobQueue } from '@/infrastructure/queue/bullmq-job-queue'
import type { TenantJob } from '@/infrastructure/queue/job-contract'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import type { BrandSourceRepository } from '../domain/brand-source'

export interface EnqueueSourceDiscoveryInput {
  brandId: string
  cursor?: string
  idempotencyKey?: string
}

export interface EnqueueSourceDiscoveryResult {
  jobRecordId: string
  queueJobId: string
  idempotencyKey: string
}

export class EnqueueSourceDiscoveryUseCase {
  constructor(
    private readonly brands: BrandSourceRepository,
    private readonly jobRecords: JobRecordRepository,
    private readonly queue: JobQueue,
    private readonly auditSink: AuditSink,
  ) {}

  async execute(
    context: AuthContext,
    input: EnqueueSourceDiscoveryInput,
  ): Promise<EnqueueSourceDiscoveryResult> {
    assertAuthorized(context, 'source.manage')

    const brand = await this.brands.findById(context.tenantId, input.brandId)
    if (!brand) throw new Error('品牌来源不存在或不属于当前租户')
    if (!brand.enabled) throw new Error('品牌来源已停用')

    const idempotencyKey = input.idempotencyKey ?? `source-discover:${brand.id}:${input.cursor ?? 'initial'}`
    const job: TenantJob = {
      tenantId: context.tenantId,
      idempotencyKey,
      payload: input.cursor ? { brandId: brand.id, cursor: input.cursor } : { brandId: brand.id },
    }

    const record = await this.jobRecords.upsertQueuedJob('source.discover', job)
    const queueJobId = await this.queue.enqueue('source.discover', job)

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'source.discovery.enqueue',
        entityType: 'Brand',
        entityId: brand.id,
        metadata: {
          jobRecordId: record.id,
          queueJobId,
          idempotencyKey,
        },
      }),
    )

    return {
      jobRecordId: record.id,
      queueJobId,
      idempotencyKey,
    }
  }
}
