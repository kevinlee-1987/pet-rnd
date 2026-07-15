/** 清库:只保留宠物+箱包。①整删纯非宠物品牌 ②产品级删非宠物品(强宠物词豁免)。
 *  默认空跑(dry-run),加 --apply 才真删。 */
import { prisma } from '@/infrastructure/prisma/client'
const t = process.env.DEV_TENANT_ID || 'tenant_dev_pet_rnd'
const APPLY = process.argv.includes('--apply')

const PURGE_DOMAINS = ['dogora.ca', 'igloocoolers.com', 'example-pet-brand.test', 'wunderpetscompany.com']
// 强宠物/箱包信号:命中则一律保留(豁免黑名单)
const KEEP = /\b(dog|cat|pet|puppy|kitten|canine|feline|kitty|doggy|pup|hound|kennel|leash|collar|harness|litter|kibble|crate|carrier|tote|backpack|sling|duffel|satchel|\bbag\b|luggage|pooch)\b/i
// 非宠物消费品黑名单(个护/家清/首饰/冷藏箱等)
const REMOVE = /(soap|shampoo|detergent|essential oil|body wash|hand ?soap|dish ?soap|laundry|\blotion\b|sanitizer|\bcandle\b|\bcooler\b|bento|lunch ?box|\bboots?\b|gift ?card|necklace|bracelet|earring|pendant|\bcharm\b|jewel|tequila|creamer|tumbler|\bmug\b|deodorant|perfume|cologne|cleaner|\bwipes?\b|beeswax|dryer ball|all.?purpose|hand wash|room spray|air freshener)/i

// ① 整品牌
const purgeBrands = await prisma.brand.findMany({ where: { tenantId: t, domain: { in: PURGE_DOMAINS } }, select: { id: true, domain: true } })
const purgeCounts = await Promise.all(purgeBrands.map(async (b) => ({ domain: b.domain, n: await prisma.sourceProduct.count({ where: { brandId: b.id } }) })))
console.log('① 整品牌删除:')
for (const p of purgeCounts) console.log(`   ${p.domain}  ${p.n} 款`)

// ② 产品级(①的品牌已级联删,重复命中无害)
const rows = await prisma.$queryRawUnsafe<Array<{ id: string; title: string; ptype: string; tags: string }>>(
  `SELECT DISTINCT ON (sp.id) sp.id, s.title, s.payload->>'productType' ptype, s.payload->'tags' tags
   FROM "SourceProduct" sp JOIN "SourceProductSnapshot" s ON s."sourceProductId"=sp.id
   WHERE sp."tenantId"=$1 ORDER BY sp.id, s."observedAt" DESC`, t)
const toRemove: string[] = []
const samples: string[] = []
for (const r of rows) {
  // 注:①的整删品牌产品会被级联删掉,这里即使命中也只是重复(deleteMany 幂等),无需排除。
  const hay = `${r.title} ${r.ptype ?? ''} ${r.tags ?? ''}`
  if (REMOVE.test(hay) && !KEEP.test(hay)) { toRemove.push(r.id); if (samples.length < 15) samples.push(r.title) }
}
console.log(`\n② 产品级删除(非宠物品,强宠物词豁免):${toRemove.length} 款`)
console.log('   样例:', samples.slice(0, 14).map((s) => s.slice(0, 34)).join(' · '))

const before = await prisma.sourceProduct.count({ where: { tenantId: t } })
if (APPLY) {
  for (const b of purgeBrands) await prisma.brand.delete({ where: { id: b.id } })
  for (let i = 0; i < toRemove.length; i += 200) await prisma.sourceProduct.deleteMany({ where: { id: { in: toRemove.slice(i, i + 200) } } })
  const after = await prisma.sourceProduct.count({ where: { tenantId: t } })
  console.log(`\n✅ 已删除。产品 ${before} → ${after}`)
} else {
  console.log(`\n(空跑)当前 ${before} 款;加 --apply 执行。`)
}
await prisma.$disconnect()
