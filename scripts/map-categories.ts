/** 用 Shopify product_type 免费映射品类(0 token)+ 按 type 清人用周边。默认空跑,--apply 执行。 */
import { prisma } from '@/infrastructure/prisma/client'
const t = process.env.DEV_TENANT_ID || 'tenant_dev_pet_rnd'
const APPLY = process.argv.includes('--apply')

// 人用周边(整删):人穿的卫衣/人戴的首饰/纯装饰吊坠
const HUMAN = /(\bhuman\b|sweatshirt|\bt-?shirt\b|necklace|bracelet|earring|(?<!collar )charm(?! bar))/i

// product_type → 品类(顺序=优先级,先具体后宽泛)
// 每条规则含英文 + 韩文 + 日文关键词。顺序=优先级(先具体后宽泛)。
const RULES: Array<[RegExp, string]> = [
  [/poo ?bags?|waste|dispenser|holder|id ?tags?|\btags?\b|keychain|accessor|charm|이름표|네임택|인식표|迷子札|ネームタグ|名札/i, '配件铭牌'],
  [/carrier|stroller|car ?seat|travel|backpack|\bslings?\b|\btotes?\b|\bbags?\b|luggage|이동장|캐리어|가방|토트백|슬링|유모차|이동가방|キャリー|バッグ|トート|スリング|カート|抱っこ/i, '出行箱包'],
  [/collar|leash|\bleads?\b|harness|하네스|목줄|리드줄|리드|넥카라|칼라|ハーネス|リード|首輪|引き綱/i, '项圈牵引'],
  [/trees?|scratch|tower|condo|\bgates?\b|\bramps?\b|\bsteps?|fence|playpen|crate|kennel|울타리|펜스|계단|캣타워|ゲート|サークル|ケージ|階段|ステップ|キャットタワー/i, '家具围栏'],
  [/\bbeds?\b|\bmats?\b|cushion|blanket|hammock|\bnests?\b|sofa|couch|\bpads?\b|cuddler|lounger|snuffle|donut|방석|쿠션|침대|베드|매트|이불|패드|하우스|담요|라이너|냉감|ベッド|マット|クッション|ハウス|カドラー|布団|ふとん|座布団|マットレス|カフェマット/i, '窝垫'],
  [/\btoys?|plush|\bchews?\b|\bballs?\b|rope|squeak|장난감|토이|노즈워크|おもちゃ|トイ|ぬいぐるみ|知育/i, '玩具'],
  [/bowls?|feeder|fountain|feeding|placemat|waterer|그릇|급식기|식기|급수기|ボウル|食器|給水器|フードボウル/i, '喂养器具'],
  [/apparel|\bcoats?\b|jacket|raincoat|sweater|hoodie|bandana|\bvests?\b|clothing|costume|pajama|\bhats?\b|t-?shirts?|\btee\b|shirts?|\bdress\b|\bpolo\b|onesie|tutu|romper|\bcami\b|tank top|\bscarf\b|crop ?top|sleeveless|bonnet|v-?neck|옷|티셔츠|원피스|후드|스카프|반다나|조끼|니트|셔츠|크롭|우비|보넷|服|ウェア|Tシャツ|ワンピース|ワンピ|パーカー|レインコート|バンダナ|スカーフ|ジャケット|ダウン|タンク|ニット|帽子|カバーオール/i, '服饰'],
]
function mapCat(pt: string): string | null {
  for (const [re, cat] of RULES) if (re.test(pt)) return cat
  return null
}

const rows = await prisma.$queryRawUnsafe<Array<{ id: string; pt: string; title: string }>>(
  `SELECT DISTINCT ON (sp.id) sp.id, coalesce(s.payload->>'productType','') pt, s.title
   FROM "SourceProduct" sp JOIN "SourceProductSnapshot" s ON s."sourceProductId"=sp.id
   WHERE sp."tenantId"=$1 ORDER BY sp.id, s."observedAt" DESC`, t)

const del: string[] = []
const remap = new Map<string, string[]>() // category → productIds
for (const r of rows) {
  if (r.pt && HUMAN.test(`${r.pt} ${r.title}`)) { del.push(r.id); continue }
  // 先按 product_type 映射;没中再从标题兜底(仍 0 token)。
  const cat = (r.pt ? mapCat(r.pt) : null) ?? mapCat(r.title)
  if (cat) { if (!remap.has(cat)) remap.set(cat, []); remap.get(cat)!.push(r.id) }
}
console.log(`删人用周边 ${del.length}`)
console.log(`可免费映射品类 ${[...remap.values()].reduce((a,b)=>a+b.length,0)} / ${rows.length}:`)
for (const [c, ids] of [...remap.entries()].sort((a,b)=>b[1].length-a[1].length)) console.log(`  ${String(ids.length).padStart(4)}  ${c}`)

if (APPLY) {
  for (let i=0;i<del.length;i+=200) await prisma.sourceProduct.deleteMany({ where: { id: { in: del.slice(i,i+200) } } })
  let n = 0
  const mapped = new Set<string>()
  for (const [cat, ids] of remap.entries()) {
    for (const id of ids) mapped.add(id)
    for (let i=0;i<ids.length;i+=200) {
      const r = await prisma.productAnalysis.updateMany({ where: { sourceProductId: { in: ids.slice(i,i+200) }, tenantId: t }, data: { category: cat } })
      n += r.count
    }
  }
  // 没映射上的(product_type/标题都无品类词):统一「未分类」,不再挂 mock 品类,等模型或人工。
  const unmapped = rows.filter((r) => !mapped.has(r.id) && !del.includes(r.id)).map((r) => r.id)
  let u = 0
  for (let i=0;i<unmapped.length;i+=200) {
    const r = await prisma.productAnalysis.updateMany({ where: { sourceProductId: { in: unmapped.slice(i,i+200) }, tenantId: t }, data: { category: '未分类' } })
    u += r.count
  }
  console.log(`\n✅ 删 ${del.length},映射 ${n},未分类 ${u},剩 ${await prisma.sourceProduct.count({ where: { tenantId: t } })}`)
} else console.log('\n(空跑)加 --apply 执行。')
await prisma.$disconnect()
