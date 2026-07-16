import { prisma } from '@/infrastructure/prisma/client'
import { failFromError, getServerAuthContext } from '../_shared/auth'
import { ok } from '../_shared/json'

export const dynamic = 'force-dynamic'

export interface SearchHit {
  group: 'product' | 'opportunity' | 'concept' | 'project'
  id: string
  title: string
  subtitle?: string
  link: string
}

/** 跨实体全局搜索(产品/机会/概念/项目),tenantId 作用域,每组限 6 条。 */
export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const q = new URL(request.url).searchParams.get('q')?.trim() ?? ''
    if (q.length < 1) return ok({ q, hits: [] as SearchHit[] })
    const tenantId = context.tenantId
    const contains = { contains: q, mode: 'insensitive' as const }

    const [snaps, opps, concepts, projects] = await Promise.all([
      prisma.sourceProductSnapshot.findMany({
        where: { tenantId, title: contains },
        orderBy: { observedAt: 'desc' },
        take: 6,
        select: { sourceProductId: true, title: true },
      }),
      prisma.opportunity.findMany({
        where: { tenantId, title: contains },
        orderBy: { createdAt: 'desc' },
        take: 6,
        select: { id: true, title: true, status: true },
      }),
      prisma.productConcept.findMany({
        where: { tenantId, title: contains },
        orderBy: { createdAt: 'desc' },
        take: 6,
        select: { id: true, title: true, status: true },
      }),
      prisma.developmentProject.findMany({
        where: { tenantId, OR: [{ name: contains }, { code: contains }] },
        orderBy: { updatedAt: 'desc' },
        take: 6,
        select: { id: true, name: true, code: true, status: true },
      }),
    ])

    // 产品按 sourceProductId 去重(同一产品多快照命中)。
    const seen = new Set<string>()
    const productHits: SearchHit[] = []
    for (const s of snaps) {
      if (seen.has(s.sourceProductId)) continue
      seen.add(s.sourceProductId)
      productHits.push({ group: 'product', id: s.sourceProductId, title: s.title, link: `/products/${s.sourceProductId}` })
    }

    const hits: SearchHit[] = [
      ...productHits,
      ...opps.map((o) => ({ group: 'opportunity' as const, id: o.id, title: o.title, subtitle: o.status, link: `/opportunities/${o.id}` })),
      ...concepts.map((c) => ({ group: 'concept' as const, id: c.id, title: c.title, subtitle: c.status, link: `/concepts/${c.id}` })),
      ...projects.map((p) => ({ group: 'project' as const, id: p.id, title: p.name, subtitle: `${p.code} · ${p.status}`, link: `/projects/${p.id}` })),
    ]

    return ok({ q, hits })
  } catch (error) {
    return failFromError(error, 'SEARCH_FAILED', '搜索失败')
  }
}
