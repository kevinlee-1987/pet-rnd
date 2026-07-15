import Redis from 'ioredis'
import { prisma } from '@/infrastructure/prisma/client'
import { fail, ok } from '../_shared/json'

export const dynamic = 'force-dynamic'

async function checkDatabase(): Promise<void> {
  await prisma.$queryRaw`SELECT 1`
}

async function checkRedis(): Promise<void> {
  const redisUrl = process.env.REDIS_URL
  if (!redisUrl) throw new Error('REDIS_URL is not configured')

  const redis = new Redis(redisUrl, {
    enableOfflineQueue: false,
    lazyConnect: true,
    maxRetriesPerRequest: 1,
  })

  try {
    await redis.connect()
    await redis.ping()
  } finally {
    redis.disconnect()
  }
}

export async function GET() {
  try {
    await Promise.all([
      checkDatabase(),
      checkRedis(),
    ])

    return ok({
      database: 'ok',
      redis: 'ok',
      time: new Date().toISOString(),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Readiness check failed'
    return fail('READY_CHECK_FAILED', message, 503)
  }
}
