import type { JobType, TenantJob } from '@/infrastructure/queue/job-contract'

export interface WorkerJob<TPayload extends Readonly<Record<string, unknown>> = Readonly<Record<string, unknown>>> {
  id?: string
  name: JobType
  data: TenantJob<TPayload>
}

export interface WorkerJobResult {
  jobId?: string
  type: JobType
  tenantId: string
  handledAt: string
  result?: unknown
}

export interface JobHandler<TPayload extends Readonly<Record<string, unknown>> = Readonly<Record<string, unknown>>> {
  handle(job: WorkerJob<TPayload>): Promise<unknown>
}

export type JobHandlerMap = Partial<Record<JobType, JobHandler>>
