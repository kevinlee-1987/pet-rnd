/** 收窄:只删明确消耗品(食品/保健/鱼类耗材/美容液/砂垫/粪袋/清洁),其余耐用硬件全留。
 *  反向黑名单,避免误删品牌型号名的笼子/窝/背带。默认空跑,--apply 才删。 */
import { prisma } from '@/infrastructure/prisma/client'
const t = process.env.DEV_TENANT_ID || 'tenant_dev_pet_rnd'
const APPLY = process.argv.includes('--apply')

// 明确消耗品 → 删。英文 + 韩文 + 日文。刻意不含 calming/spray/powder/bed 等会误伤硬件的词。
const CONSUMABLE = /(\bfood\b|\btreats?\b|\bchew\b|kibble|biscuit|jerky|topper|freeze.?dried|\bsnacks?\b|dental|supplement|vitamin|probiotic|fish oil|salmon oil|coconut oil|medication|dewormer|\bflea\b|\btick\b|wormer|prazi|ich-?x|\bshrimp\b|\bflakes?\b|\bpellets?\b|water condition|\bmarine\b|aquarium|\bfrozen\b|shampoo|conditioner|\bwipes?\b|deodor|cologne|\bbalm\b|pee pad|training pad|potty pad|puppy pad|waste bag|poop bag|\bstain\b|\bodor\b|cleaner|health aid|freshener|\bgel\b|\bpaste\b|spray cleaner|essential oil|사료|간식|스낵|츄르|영양제|샴푸|물티슈|배변패드|모래|간식캔|육포|おやつ|フード|ジャーキー|ちゅ〜る|ちゅーる|サプリ|シャンプー|ウェットティッシュ|ペットシーツ|猫砂|トイレ砂|\b缶\b|おやつ缶)/i

const rows = await prisma.$queryRawUnsafe<Array<{ id: string; title: string; ptype: string; tags: string }>>(
  `SELECT DISTINCT ON (sp.id) sp.id, s.title, s.payload->>'productType' ptype, s.payload->'tags' tags
   FROM "SourceProduct" sp JOIN "SourceProductSnapshot" s ON s."sourceProductId"=sp.id
   WHERE sp."tenantId"=$1 ORDER BY sp.id, s."observedAt" DESC`, t)

const remove: string[] = [], removeS: string[] = []
for (const r of rows) {
  // 只看标题+品类,不看 tags(营销标签含 treat/snack 会连累项圈/玩具等硬件)。
  const hay = `${r.title} ${r.ptype ?? ''}`
  // 核心硬件绝对豁免(项圈/牵引/胸背/笼/窝/背包/服饰/家具/容器器具),含消耗词也留。
  const durable = /(pouch|dispenser|holder|\bbowl\b|feeder|fountain|\btoy|container|storage|station|tote|carrier|crate|kennel|collar|leash|\blead\b|harness|\bbed\b|\bmat\b|sling|backpack|\bcoat\b|jacket|raincoat|sweater|hoodie|apparel|bandana|\bvest\b|scratch|cat tree|tower|condo|hammock|\bgate\b|stroller|\bpen\b|playpen|cushion|blanket)/i.test(hay)
  if (CONSUMABLE.test(hay) && !durable) { remove.push(r.id); if (removeS.length < 24) removeS.push(r.title) }
}
console.log(`总 ${rows.length}  →  删消耗品 ${remove.length}  留 ${rows.length - remove.length}`)
console.log('\n删(样例):', removeS.map((s) => s.slice(0, 30)).join(' · '))
if (APPLY) {
  for (let i = 0; i < remove.length; i += 200) await prisma.sourceProduct.deleteMany({ where: { id: { in: remove.slice(i, i + 200) } } })
  console.log(`\n✅ 已删 ${remove.length},剩 ${await prisma.sourceProduct.count({ where: { tenantId: t } })}`)
} else console.log('\n(空跑)加 --apply 执行。')
await prisma.$disconnect()
