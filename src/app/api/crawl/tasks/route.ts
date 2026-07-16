import { prisma } from '@/infrastructure/prisma/client'
import { failFromError, getServerAuthContext } from '../../_shared/auth'
import { ok } from '../../_shared/json'

export const dynamic = 'force-dynamic'

/** 从任意粘贴文本中抽取域名(兼容「美国  worldwise.com」这种带地区前缀的行)。 */
function parseDomains(text: unknown): string[] {
  if (typeof text !== 'string') return []
  const re = /\b([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}\b/gi
  const found = (text.match(re) ?? []).map((d) => d.toLowerCase().replace(/^www\./, ''))
  return [...new Set(found)].filter((d) => d.includes('.') && !d.endsWith('.'))
}

export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    // ?deleted=true 只看回收站;默认排除软删。
    const showDeleted = new URL(request.url).searchParams.get('deleted') === 'true'
    const tasks = await prisma.crawlTask.findMany({
      where: { tenantId: context.tenantId, deletedAt: showDeleted ? { not: null } : null },
      orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, domain: true, status: true, productCount: true, message: true, updatedAt: true },
    })
    return ok({ tasks: tasks.map((t) => ({ ...t, updatedAt: t.updatedAt.toISOString() })), deleted: showDeleted })
  } catch (error) {
    return failFromError(error, 'CRAWL_TASKS_READ_FAILED', '抓取任务读取失败')
  }
}

export async function POST(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const body = (await request.json().catch(() => ({}))) as { text?: unknown; domains?: unknown }
    const fromText = parseDomains(body.text)
    const fromArr = Array.isArray(body.domains) ? parseDomains(body.domains.join('\n')) : []
    const domains = [...new Set([...fromText, ...fromArr])].slice(0, 500)
    if (domains.length === 0) throw new Error('没解析到域名')

    // 已入库(该域名品牌下已有产品)的直接跳过,不重复抓。
    const crawledBrands = await prisma.brand.findMany({
      where: { tenantId: context.tenantId, products: { some: {} } },
      select: { domain: true },
    })
    const crawled = new Set(crawledBrands.map((b) => b.domain.toLowerCase().replace(/^www\./, '')))

    // 已入队/进行中的不重置;done/failed 的重置为 pending 以便重试。
    let created = 0
    let skippedCrawled = 0
    for (const domain of domains) {
      if (crawled.has(domain)) { skippedCrawled += 1; continue }
      const existing = await prisma.crawlTask.findUnique({ where: { tenantId_domain: { tenantId: context.tenantId, domain } } })
      if (!existing) {
        await prisma.crawlTask.create({ data: { tenantId: context.tenantId, domain } })
        created += 1
      } else if (existing.deletedAt || existing.status === 'done' || existing.status === 'failed') {
        // 重新粘贴:软删的一并恢复,done/failed 重置为待抓。
        await prisma.crawlTask.update({ where: { id: existing.id }, data: { status: 'pending', message: null, productCount: 0, deletedAt: null } })
        if (existing.deletedAt) created += 1
      }
    }
    return ok({ parsed: domains.length, created, skippedCrawled }, { status: 201 })
  } catch (error) {
    return failFromError(error, 'CRAWL_TASKS_CREATE_FAILED', '抓取任务创建失败', 400)
  }
}
