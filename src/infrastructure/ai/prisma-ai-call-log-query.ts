import type { PrismaClient } from '@prisma/client'

export interface AiUsageBucket {
  key: string
  calls: number
  cost: number
}

export interface AiUsageSummary {
  totalCalls: number
  totalCost: number
  currency: string
  byCapability: AiUsageBucket[]
  byProvider: AiUsageBucket[]
  byModel: AiUsageBucket[]
  windowDays: number
}

function num(v: string | null): number {
  if (!v) return 0
  const n = Number.parseFloat(v)
  return Number.isFinite(n) ? n : 0
}

function bucket(rows: Array<{ key: string; cost: number }>): AiUsageBucket[] {
  const m = new Map<string, { calls: number; cost: number }>()
  for (const r of rows) {
    const cur = m.get(r.key) ?? { calls: 0, cost: 0 }
    cur.calls += 1
    cur.cost += r.cost
    m.set(r.key, cur)
  }
  return [...m.entries()]
    .map(([key, v]) => ({ key, calls: v.calls, cost: Math.round(v.cost * 10000) / 10000 }))
    .sort((a, b) => b.calls - a.calls)
}

export class PrismaAiCallLogQuery {
  constructor(private readonly prisma: PrismaClient) {}

  /** 汇总近 windowDays 天的 AI 调用与成本(tenantId 作用域,cost 为字符串在 JS 内数值求和)。 */
  async summarize(tenantId: string, windowDays = 30): Promise<AiUsageSummary> {
    const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000)
    const rows = await this.prisma.aiCallLog.findMany({
      where: { tenantId, createdAt: { gte: since } },
      select: { capability: true, provider: true, model: true, costEstimate: true, currency: true },
      take: 20000,
    })

    const enriched = rows.map((r) => ({ ...r, cost: num(r.costEstimate) }))
    const totalCost = enriched.reduce((a, r) => a + r.cost, 0)
    const currency = enriched.find((r) => r.currency)?.currency ?? 'USD'

    return {
      totalCalls: enriched.length,
      totalCost: Math.round(totalCost * 10000) / 10000,
      currency,
      byCapability: bucket(enriched.map((r) => ({ key: r.capability, cost: r.cost }))),
      byProvider: bucket(enriched.map((r) => ({ key: r.provider, cost: r.cost }))),
      byModel: bucket(enriched.map((r) => ({ key: r.model, cost: r.cost }))).slice(0, 8),
      windowDays,
    }
  }
}
