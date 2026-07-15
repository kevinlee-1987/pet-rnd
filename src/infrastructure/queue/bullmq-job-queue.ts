import { Queue } from 'bullmq'
import type { RedisOptions } from 'ioredis'
import { jobDeduplicationId, queueName, type JobType, type TenantJob } from './job-contract'

export interface JobQueue {
  enqueue<TPayload extends Readonly<Record<string, unknown>>>(
    type: JobType,
    job: TenantJob<TPayload>,
  ): Promise<string>
}

export class BullMqJobQueue implements JobQueue {
  private readonly queue: Queue

  constructor(connection: RedisOptions, name = queueName) {
    this.queue = new Queue(name, { connection })
  }

  async enqueue<TPayload extends Readonly<Record<string, unknown>>>(
    type: JobType,
    job: TenantJob<TPayload>,
  ): Promise<string> {
    const queued = await this.queue.add(type, job, {
      jobId: jobDeduplicationId(type, job),
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: 1000,
      removeOnFail: 5000,
    })

    if (!queued.id) throw new Error('队列未返回任务 ID')
    return queued.id
  }

  async close(): Promise<void> {
    await this.queue.close()
  }
}
