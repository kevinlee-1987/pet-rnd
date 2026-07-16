import { Worker } from 'bullmq'
import IORedis from 'ioredis'
import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { loadDotEnv } from '@/infrastructure/env/load-dotenv'
import { PrismaJobRecordRepository } from '@/infrastructure/jobs/prisma-job-record-repository'
import { prisma } from '@/infrastructure/prisma/client'
import { queueName, type JobType, type TenantJob } from '@/infrastructure/queue/job-contract'
import { createJobQueue } from '@/infrastructure/queue/create-job-queue'
import { PrismaBrandSourceRepository } from '@/modules/intelligence/infrastructure/prisma-brand-source-repository'
import { PrismaSourceProductRepository } from '@/modules/intelligence/infrastructure/prisma-source-product-repository'
import { createDefaultSourceAdapterRegistry } from '@/modules/intelligence/infrastructure/source-adapter-registry'
import { PrismaVisual3DRepository } from '@/modules/visual-3d/infrastructure/prisma-visual-3d-repository'
import { PrismaConceptImageRepository } from '@/modules/knowledge-ai/infrastructure/prisma-concept-image-repository'
import { PrismaProductAnalysisRepository } from '@/modules/product-library/infrastructure/prisma-product-analysis-repository'
import { PrismaAiProviderRepository } from '@/modules/ai-providers/infrastructure/prisma-ai-provider-repository'
import { createTenantVisionResolver } from '@/modules/ai-providers/application/resolve-vision-provider'
import { createTenantImageResolver } from '@/modules/ai-providers/application/resolve-image-provider'
import { createTenant3DResolver } from '@/modules/ai-providers/application/resolve-3d-provider'
import { createObjectStorage } from '@/infrastructure/storage/create-object-storage'
import { PrismaAiCallLogSink } from '@/infrastructure/ai/prisma-ai-call-log-sink'
import { PrismaNotificationSink } from '@/infrastructure/notifications/prisma-notification-sink'
import { WorkerJobRouter } from './job-router'
import { createSourceHandlers } from './source/source-handlers'
import { Visual3DGenerateHandler } from './visual-3d/visual-3d-handlers'
import { ConceptImageHandler } from './knowledge-ai/concept-image-handler'
import { AnalyzeReferenceHandler } from './knowledge-ai/analyze-reference-handler'
import { ProductAnalysisHandler } from './product-library/product-analysis-handler'

loadDotEnv()

const redisUrl = process.env.REDIS_URL
if (!redisUrl) throw new Error('REDIS_URL 未配置')

// 产品快照落库后,自动入队 AI 视觉解析,让发现/导入的产品带解析进产品库。
const analysisQueue = createJobQueue()
const analysisJobRecords = new PrismaJobRecordRepository(prisma)
const analysisEnqueuer = {
  async enqueueAnalysis(tenantId: string, sourceProductId: string, contentHash: string): Promise<void> {
    // 按内容哈希去重:内容变化才重解析,未变的重复发现不浪费。
    const job = {
      tenantId,
      idempotencyKey: `analyze-product:${sourceProductId}:${contentHash}`,
      payload: { sourceProductId },
    }
    // 必须先建 Job 记录(Worker 侧 markRunning 依赖它),再入队。
    await analysisJobRecords.upsertQueuedJob('ai.analyze-product', job)
    await analysisQueue.enqueue('ai.analyze-product', job)
  },
}

const sourceHandlers = createSourceHandlers({
  brands: new PrismaBrandSourceRepository(prisma),
  sourceProducts: new PrismaSourceProductRepository(prisma),
  adapters: createDefaultSourceAdapterRegistry(),
  auditSink: new PrismaAuditSink(prisma),
  analysisEnqueuer,
})
const objectStorage = createObjectStorage()
const aiCallLog = new PrismaAiCallLogSink(prisma)
const visual3DHandler = new Visual3DGenerateHandler({
  visuals: new PrismaVisual3DRepository(prisma),
  resolveProvider: createTenant3DResolver(new PrismaAiProviderRepository(prisma), objectStorage),
  auditSink: new PrismaAuditSink(prisma),
  aiCallLog,
})
const conceptImageHandler = new ConceptImageHandler({
  images: new PrismaConceptImageRepository(prisma),
  resolveProvider: createTenantImageResolver(new PrismaAiProviderRepository(prisma), objectStorage),
  auditSink: new PrismaAuditSink(prisma),
  aiCallLog,
  notifications: new PrismaNotificationSink(prisma),
})
const productAnalysisHandler = new ProductAnalysisHandler({
  analysis: new PrismaProductAnalysisRepository(prisma),
  resolveProvider: createTenantVisionResolver(new PrismaAiProviderRepository(prisma)),
  auditSink: new PrismaAuditSink(prisma),
  aiCallLog,
})
const analyzeReferenceHandler = new AnalyzeReferenceHandler({
  resolveProvider: createTenantImageResolver(new PrismaAiProviderRepository(prisma), objectStorage),
  auditSink: new PrismaAuditSink(prisma),
  aiCallLog,
})
const router = new WorkerJobRouter({
  'source.discover': sourceHandlers.discover,
  'source.fetch-product': sourceHandlers.fetchProduct,
  'ai.generate-3d-visual': visual3DHandler,
  'ai.generate-concept': conceptImageHandler,
  'ai.analyze-product': productAnalysisHandler,
  'ai.analyze-reference': analyzeReferenceHandler,
}, new PrismaJobRecordRepository(prisma))

const connection = new IORedis(redisUrl, { maxRetriesPerRequest: null })
const worker = new Worker(
  queueName,
  async (job) => router.handle({
    id: job.id,
    name: job.name as JobType,
    data: job.data as TenantJob,
  }),
  { connection },
)

worker.on('failed', (job, error) => {
  process.stderr.write(`任务 ${job?.id ?? 'unknown'} 失败：${error.message}\n`)
})

async function shutdown(): Promise<void> {
  await worker.close()
  await analysisQueue.close()
  await connection.quit()
  await prisma.$disconnect()
}

process.on('SIGINT', () => void shutdown())
process.on('SIGTERM', () => void shutdown())
