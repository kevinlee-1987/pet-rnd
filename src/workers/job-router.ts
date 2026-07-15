import type { JobRecordRepository } from '@/infrastructure/jobs/job-record-repository'
import { assertTenantJob, type JobType } from '@/infrastructure/queue/job-contract'
import type { JobHandlerMap, WorkerJob, WorkerJobResult } from './job-handler'

export class WorkerJobRouter {
  constructor(
    private readonly handlers: JobHandlerMap,
    private readonly jobRecords?: JobRecordRepository,
  ) {}

  async handle(job: WorkerJob): Promise<WorkerJobResult> {
    assertTenantJob(job.data)

    const handler = this.handlers[job.name]
    if (!handler) throw new Error(`未注册任务处理器：${job.name}`)

    await this.jobRecords?.markRunning(job.name, job.data)

    try {
      const result = await handler.handle(job)
      const response = {
        jobId: job.id,
        type: job.name as JobType,
        tenantId: job.data.tenantId,
        handledAt: new Date().toISOString(),
        result,
      }
      await this.jobRecords?.markDone(job.name, job.data, response)
      return response
    } catch (error) {
      const message = error instanceof Error ? error.message : '任务处理失败'
      await this.jobRecords?.markFailed(job.name, job.data, message)
      throw error
    }
  }
}
