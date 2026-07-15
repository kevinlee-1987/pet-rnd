/** 把「未分类」产品重新入队 AI 解析(走能力绑定 vision = 本地 qwen3-vl)。
 *  分批入队,worker 逐个处理;可随时停 worker 暂停,再启动继续(已解析的不会重复,靠 category 判断)。 */
import { loadDotEnv } from '@/infrastructure/env/load-dotenv'
import { PrismaJobRecordRepository } from '@/infrastructure/jobs/prisma-job-record-repository'
import { prisma } from '@/infrastructure/prisma/client'
import { createJobQueue } from '@/infrastructure/queue/create-job-queue'

loadDotEnv()

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : undefined
}

async function main(): Promise<void> {
  const tenantId = process.env.DEV_TENANT_ID || 'tenant_dev_pet_rnd'
  const stamp = arg('stamp') || String(Date.now())

  const targets = await prisma.productAnalysis.findMany({
    where: { tenantId, category: '未分类' },
    select: { sourceProductId: true },
  })
  const queue = createJobQueue()
  const jobRecords = new PrismaJobRecordRepository(prisma)
  let enqueued = 0
  for (const { sourceProductId } of targets) {
    // stamp 让本轮任务唯一(不与历史完成任务撞去重);同一轮内幂等。
    const job = { tenantId, idempotencyKey: `reanalyze:${stamp}:${sourceProductId}`, payload: { sourceProductId } }
    await jobRecords.upsertQueuedJob('ai.analyze-product', job)
    await queue.enqueue('ai.analyze-product', job)
    enqueued += 1
  }
  await queue.close()
  await prisma.$disconnect()
  process.stdout.write(`已入队 ${enqueued} 个未分类产品,worker 将用本地 qwen3-vl 逐个看图解析。\n`)
}

main().catch((e) => {
  process.stderr.write(`入队失败:${e instanceof Error ? e.message : String(e)}\n`)
  process.exit(1)
})
