/**
 * 回填:把存量 ProductAnalysis 的 material/style/audience 归一到标准桶。
 * 空跑(默认)只统计;`--apply` 才真正更新。
 *   npx tsx scripts/normalize-facets.ts
 *   npx tsx scripts/normalize-facets.ts --apply
 */
import { loadDotEnv } from '../src/infrastructure/env/load-dotenv'
import { prisma } from '../src/infrastructure/prisma/client'
import {
  canonicalAudience,
  canonicalMaterial,
  canonicalStyle,
} from '../src/modules/product-library/domain/facet-normalize'

loadDotEnv()

const apply = process.argv.includes('--apply')

async function main(): Promise<void> {
  const rows = await prisma.productAnalysis.findMany({
    select: { id: true, material: true, style: true, audience: true },
  })
  process.stdout.write(`扫描 ${rows.length} 条解析\n`)

  let changed = 0
  for (const r of rows) {
    const material = canonicalMaterial(r.material)
    const style = canonicalStyle(r.style)
    const audience = canonicalAudience(r.audience)
    if (material === r.material && style === r.style && audience === r.audience) continue
    changed += 1
    if (apply) {
      await prisma.productAnalysis.update({ where: { id: r.id }, data: { material, style, audience } })
    }
  }

  process.stdout.write(`${apply ? '已更新' : '将更新'} ${changed} 条\n`)

  // 归一后各维度 distinct 数量(用于确认收敛效果)。
  for (const field of ['material', 'style', 'audience'] as const) {
    const g = await prisma.productAnalysis.groupBy({ by: [field], where: { [field]: { not: null } }, _count: { _all: true } })
    process.stdout.write(`${field}: ${g.length} 个${apply ? '(已归一)' : '(当前)'} distinct 值\n`)
  }

  await prisma.$disconnect()
}

main().catch((e) => {
  process.stderr.write(String(e) + '\n')
  process.exit(1)
})
