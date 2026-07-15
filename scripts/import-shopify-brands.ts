/**
 * 批量导入 Shopify 宠物品牌 → 建 Brand(policy: shopify-products)+ 入队发现任务。
 * worker 会拉 products.json、落库快照、并自动触发 9 维视觉解析。
 *
 * 用法:
 *   tsx scripts/import-shopify-brands.ts [--limit 50] [--domains a.com,b.com]
 *   不传 --domains 用内置已验证的 Shopify 站清单。
 */
import { loadDotEnv } from '@/infrastructure/env/load-dotenv'
import { PrismaJobRecordRepository } from '@/infrastructure/jobs/prisma-job-record-repository'
import { prisma } from '@/infrastructure/prisma/client'
import { createJobQueue } from '@/infrastructure/queue/create-job-queue'

loadDotEnv()

// 已实测 products.json 可用的 Shopify 站(域名 → 币种猜测按 TLD/地区)。
const VERIFIED: Array<{ domain: string; currency: string }> = [
  { domain: 'blueberrypet.com', currency: 'USD' },
  { domain: 'primopads.com', currency: 'USD' },
  { domain: 'fabdog.com', currency: 'USD' },
  { domain: 'pawsomecouture.com', currency: 'USD' },
  { domain: 'barkappeal.com', currency: 'USD' },
  { domain: 'frenchiebulldog.com', currency: 'USD' },
  { domain: 'wolfgangusa.com', currency: 'USD' },
  { domain: 'parkerandco.ca', currency: 'CAD' },
  { domain: 'friendshipcollar.com', currency: 'USD' },
  { domain: 'pawpawdear.com', currency: 'CAD' },
  { domain: 'dogora.ca', currency: 'CAD' },
  { domain: 'northhoundlife.com', currency: 'CAD' },
  { domain: 'silverpawdog.com', currency: 'CAD' },
  { domain: 'hartmanandrose.com', currency: 'USD' },
  { domain: 'rockymountaindog.com', currency: 'CAD' },
  { domain: 'woofconcept.com', currency: 'CAD' },
  { domain: 'alpinedogco.ca', currency: 'CAD' },
  { domain: 'playpetbrands.com', currency: 'USD' },
  { domain: 'carolinapetcompany.com', currency: 'USD' },
  { domain: 'oft-store.com', currency: 'JPY' },
  { domain: 'citydog.jp', currency: 'JPY' },
  { domain: 'majesticpet.com', currency: 'USD' },
  { domain: 'bestfriendsbysheri.com', currency: 'USD' },
  { domain: 'lupinepet.com', currency: 'USD' },
  { domain: 'upcountryinc.com', currency: 'USD' },
  { domain: 'khpet.com', currency: 'USD' },
  { domain: 'doglinegroup.com', currency: 'USD' },
  { domain: 'diggs.pet', currency: 'USD' },
  { domain: 'sleepypod.com', currency: 'USD' },
  { domain: 'petlife.com', currency: 'USD' },
  { domain: 'igloocoolers.com', currency: 'USD' },
  { domain: 'wunderpetscompany.com', currency: 'USD' },
]

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : undefined
}

function brandName(domain: string): string {
  const base = domain.replace(/\.(com|co|ca|jp|kr|net|org|pet)(\.[a-z]+)?$/i, '').replace(/[-.]/g, ' ')
  return base.replace(/\b\w/g, (c) => c.toUpperCase())
}

async function main(): Promise<void> {
  const tenantId = process.env.DEV_TENANT_ID || 'tenant_dev_pet_rnd'
  const limit = Number(arg('limit') ?? 50)
  const adapterType = arg('adapter') ?? 'shopify-products' // shopify-products | woocommerce
  const domainsArg = arg('domains')
  const targets = domainsArg
    ? domainsArg.split(',').map((d) => ({ domain: d.trim(), currency: 'USD' })).filter((t) => t.domain)
    : VERIFIED

  const queue = createJobQueue()
  const jobRecords = new PrismaJobRecordRepository(prisma)
  let created = 0
  let enqueued = 0

  for (const { domain, currency } of targets) {
    const policy = { adapterType, domain, currency, limit }
    const brand = await prisma.brand.upsert({
      where: { tenantId_domain: { tenantId, domain } },
      create: { tenantId, name: brandName(domain), domain, enabled: true, policy },
      update: { policy, enabled: true },
    })
    created += 1

    const job = {
      tenantId,
      idempotencyKey: `discover:${brand.id}:shopify:${limit}`,
      payload: { brandId: brand.id },
    }
    await jobRecords.upsertQueuedJob('source.discover', job)
    await queue.enqueue('source.discover', job)
    enqueued += 1
    process.stdout.write(`✓ ${domain} [${adapterType}] → brand ${brand.id}(发现任务已入队,每页 ${limit})\n`)
  }

  await queue.close()
  await prisma.$disconnect()
  process.stdout.write(`\n完成:${created} 个品牌,${enqueued} 个发现任务入队。worker 将拉取产品并触发 9 维解析。\n`)
}

main().catch((error) => {
  process.stderr.write(`导入失败:${error instanceof Error ? error.message : String(error)}\n`)
  process.exit(1)
})
