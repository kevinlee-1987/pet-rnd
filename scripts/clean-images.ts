/** 存量图清洗:对所有 SourceProductSnapshot.payload 里的 imageUrls(及 raw.imageUrls)
 *  套用 filterImageUrls,去掉 logo/图标/占位/小尺寸等低质图,不动 contentHash。
 *  默认空跑(dry-run),加 --apply 才真写。 */
import { prisma } from '@/infrastructure/prisma/client'
import { filterImageUrls } from '@/modules/intelligence/domain/image-quality'

const t = process.env.DEV_TENANT_ID || 'tenant_dev_pet_rnd'
const APPLY = process.argv.includes('--apply')
const PAGE = 500

function cleanPayload(payload: unknown): { next: Record<string, unknown>; before: number; after: number } | null {
  if (!payload || typeof payload !== 'object') return null
  const p = payload as Record<string, unknown>
  const orig = Array.isArray(p.imageUrls) ? (p.imageUrls as unknown[]).filter((x) => typeof x === 'string') : []
  const cleaned = filterImageUrls(orig as string[])
  // raw.imageUrls 同步清一遍(部分适配器把图也塞进 raw)
  let rawChanged = false
  let raw = p.raw
  if (raw && typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).imageUrls)) {
    const r = raw as Record<string, unknown>
    const rCleaned = filterImageUrls((r.imageUrls as unknown[]).map((x) => (typeof x === 'string' ? x : '')))
    if (rCleaned.length !== (r.imageUrls as unknown[]).length) { raw = { ...r, imageUrls: rCleaned }; rawChanged = true }
  }
  if (cleaned.length === orig.length && !rawChanged) return null // 无变化
  return { next: { ...p, imageUrls: cleaned, raw }, before: orig.length, after: cleaned.length }
}

let cursor: string | undefined
let scanned = 0
let changed = 0
let removedImgs = 0
let emptied = 0 // 清完变成 0 图的快照数
const samples: string[] = []

for (;;) {
  const rows = await prisma.sourceProductSnapshot.findMany({
    where: { tenantId: t },
    select: { id: true, title: true, payload: true },
    orderBy: { id: 'asc' },
    take: PAGE,
    ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
  })
  if (rows.length === 0) break
  cursor = rows[rows.length - 1].id
  for (const row of rows) {
    scanned += 1
    const res = cleanPayload(row.payload)
    if (!res) continue
    changed += 1
    removedImgs += res.before - res.after
    if (res.after === 0 && res.before > 0) emptied += 1
    if (samples.length < 12 && res.before !== res.after) samples.push(`${row.title.slice(0, 30)}  ${res.before}→${res.after}`)
    if (APPLY) await prisma.sourceProductSnapshot.update({ where: { id: row.id }, data: { payload: res.next as object } })
  }
  process.stdout.write(`\r  扫描 ${scanned}  命中 ${changed}  去图 ${removedImgs}`)
}

console.log(`\n\n扫描快照 ${scanned} 个，需清洗 ${changed} 个，共去除低质图 ${removedImgs} 张，其中 ${emptied} 个快照清完变 0 图。`)
console.log('样例:')
for (const s of samples) console.log('  ' + s)
console.log(APPLY ? '\n✅ 已写回。' : '\n(空跑 · 加 --apply 才真写)')

await prisma.$disconnect()
