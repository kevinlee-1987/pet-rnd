import { BullMqJobQueue } from './bullmq-job-queue'

export function createJobQueue(): BullMqJobQueue {
  const redisUrl = process.env.REDIS_URL
  if (!redisUrl) throw new Error('REDIS_URL 未配置')
  const parsed = new URL(redisUrl)
  return new BullMqJobQueue({
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 6379,
    username: parsed.username || undefined,
    password: parsed.password || undefined,
    db: parsed.pathname.length > 1 ? Number(parsed.pathname.slice(1)) : 0,
  })
}
