import type { JobType, TenantJob } from '@/infrastructure/queue/job-contract'

export interface JobRecord {
  id: string
  tenantId: string
  type: string
  idempotencyKey: string
}

export interface JobRecordRepository {
  upsertQueuedJob(type: JobType, job: TenantJob): Promise<JobRecord>
  markRunning(type: JobType, job: TenantJob): Promise<void>
  markDone(type: JobType, job: TenantJob, result: unknown): Promise<void>
  markFailed(type: JobType, job: TenantJob, error: string): Promise<void>
}
