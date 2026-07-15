/** 翻页补全:对所有 shopify/woo 品牌,从头跟着 nextCursor 抓到底(已有页去重、只增新页)。
 *  复用适配器 + recordSnapshot + 解析入队。CF 挡的站会抛错→跳过(需用扩展)。 */
import { loadDotEnv } from '@/infrastructure/env/load-dotenv'
import { PrismaJobRecordRepository } from '@/infrastructure/jobs/prisma-job-record-repository'
import { prisma } from '@/infrastructure/prisma/client'
import { createJobQueue } from '@/infrastructure/queue/create-job-queue'
import { createDefaultSourceAdapterRegistry } from '@/modules/intelligence/infrastructure/source-adapter-registry'
import { PrismaSourceProductRepository } from '@/modules/intelligence/infrastructure/prisma-source-product-repository'

loadDotEnv()

const MAX_PAGES = 25
const SUPPORTED = ['shopify-products', 'woocommerce']

async function main(): Promise<void> {
  const tenantId = process.env.DEV_TENANT_ID || 'tenant_dev_pet_rnd'
  const registry = createDefaultSourceAdapterRegistry()
  const sourceRepo = new PrismaSourceProductRepository(prisma)
  const queue = createJobQueue()
  const jobRecords = new PrismaJobRecordRepository(prisma)

  const enqueueAnalysis = async (sid: string, hash: string): Promise<void> => {
    const job = { tenantId, idempotencyKey: `analyze-product:${sid}:${hash}`, payload: { sourceProductId: sid } }
    try {
      await jobRecords.upsertQueuedJob('ai.analyze-product', job)
      await queue.enqueue('ai.analyze-product', job)
    } catch { /* ignore */ }
  }

  const domArg = process.argv.indexOf('--domains')
  const only = domArg >= 0 ? new Set(process.argv[domArg + 1].split(',').map((d) => d.trim())) : null
  const brands = (await prisma.brand.findMany({ where: { tenantId }, select: { id: true, domain: true, policy: true } }))
    .filter((b) => !only || only.has(b.domain))
  let totalNew = 0
  const failed: string[] = []

  for (const brand of brands) {
    const policy = brand.policy as { adapterType?: string } | null
    const adapterType = policy?.adapterType
    if (!adapterType || !SUPPORTED.includes(adapterType)) continue

    const adapter = registry.get(adapterType)
    let cursor: string | undefined
    let pages = 0
    let recorded = 0
    try {
      while (pages < MAX_PAGES) {
        const result = await adapter.discoverProducts(brand.policy, cursor)
        for (const p of result.products) {
          const snap = await sourceRepo.recordSnapshot(tenantId, brand.id, p)
          recorded += 1
          await enqueueAnalysis(snap.sourceProductId, snap.contentHash)
        }
        pages += 1
        if (!result.nextCursor) break
        cursor = result.nextCursor
      }
      totalNew += recorded
      process.stdout.write(`✓ ${brand.domain}: 抓取 ${recorded}(${pages} 页)\n`)
    } catch (error) {
      failed.push(`${brand.domain}(${error instanceof Error ? error.message.slice(0, 60) : 'err'})`)
      process.stdout.write(`✗ ${brand.domain}: ${error instanceof Error ? error.message.slice(0, 80) : 'err'}\n`)
    }
  }

  await queue.close()
  await prisma.$disconnect()
  process.stdout.write(`\n完成:累计记录 ${totalNew} 次快照。`)
  if (failed.length) process.stdout.write(`\n需用扩展抓(服务器被挡):\n  ${failed.join('\n  ')}\n`)
}

main().catch((e) => {
  process.stderr.write(`补全失败:${e instanceof Error ? e.message : String(e)}\n`)
  process.exit(1)
})
