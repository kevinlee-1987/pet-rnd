import { prisma } from '@/infrastructure/prisma/client'
import { failFromError, getServerAuthContext } from '../_shared/auth'
import { ok } from '../_shared/json'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const jobs = await prisma.job.findMany({
      where: { tenantId: context.tenantId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        type: true,
        status: true,
        idempotencyKey: true,
        payload: true,
        result: true,
        error: true,
        attempts: true,
        createdAt: true,
        updatedAt: true,
      },
    })

    return ok({
      tenantId: context.tenantId,
      jobs: jobs.map((job) => ({
        ...job,
        createdAt: job.createdAt.toISOString(),
        updatedAt: job.updatedAt.toISOString(),
      })),
    })
  } catch (error) {
    return failFromError(error, 'JOBS_READ_FAILED', '任务读取失败')
  }
}
