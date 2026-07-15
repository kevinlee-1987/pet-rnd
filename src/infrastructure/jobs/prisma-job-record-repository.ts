import type { Prisma, PrismaClient } from '@prisma/client'
import type { JobType, TenantJob } from '@/infrastructure/queue/job-contract'
import { assertTenantJob } from '@/infrastructure/queue/job-contract'
import type { JobRecord, JobRecordRepository } from './job-record-repository'

export class PrismaJobRecordRepository implements JobRecordRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async upsertQueuedJob(type: JobType, job: TenantJob): Promise<JobRecord> {
    assertTenantJob(job)

    return this.prisma.job.upsert({
      where: {
        tenantId_type_idempotencyKey: {
          tenantId: job.tenantId,
          type,
          idempotencyKey: job.idempotencyKey,
        },
      },
      create: {
        tenantId: job.tenantId,
        type,
        idempotencyKey: job.idempotencyKey,
        payload: job.payload as Prisma.InputJsonValue,
      },
      update: {
        payload: job.payload as Prisma.InputJsonValue,
      },
      select: {
        id: true,
        tenantId: true,
        type: true,
        idempotencyKey: true,
      },
    })
  }

  async markRunning(type: JobType, job: TenantJob): Promise<void> {
    assertTenantJob(job)
    await this.prisma.job.update({
      where: {
        tenantId_type_idempotencyKey: {
          tenantId: job.tenantId,
          type,
          idempotencyKey: job.idempotencyKey,
        },
      },
      data: {
        status: 'RUNNING',
        attempts: { increment: 1 },
        error: null,
      },
    })
  }

  async markDone(type: JobType, job: TenantJob, result: unknown): Promise<void> {
    assertTenantJob(job)
    await this.prisma.job.update({
      where: {
        tenantId_type_idempotencyKey: {
          tenantId: job.tenantId,
          type,
          idempotencyKey: job.idempotencyKey,
        },
      },
      data: {
        status: 'DONE',
        result: result as Prisma.InputJsonValue,
        error: null,
      },
    })
  }

  async markFailed(type: JobType, job: TenantJob, error: string): Promise<void> {
    assertTenantJob(job)
    await this.prisma.job.update({
      where: {
        tenantId_type_idempotencyKey: {
          tenantId: job.tenantId,
          type,
          idempotencyKey: job.idempotencyKey,
        },
      },
      data: {
        status: 'FAILED',
        error,
      },
    })
  }
}
