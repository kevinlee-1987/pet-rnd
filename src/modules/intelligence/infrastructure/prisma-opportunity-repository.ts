import type { PrismaClient } from '@prisma/client'
import type {
  CreateOpportunityInput,
  OpportunityDetail,
  OpportunityRepository,
  OpportunitySummary,
} from '../domain/opportunity'
import { isOpportunityStatus, type OpportunityStatus } from '../domain/opportunity-state'

function coerceStatus(value: string): OpportunityStatus {
  // 数据库存的是 String；理论上只会被状态机写入合法值，兜底回退到 DRAFT。
  return isOpportunityStatus(value) ? value : 'DRAFT'
}

export class PrismaOpportunityRepository implements OpportunityRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createFromInspirations(
    tenantId: string,
    input: CreateOpportunityInput,
  ): Promise<{ opportunityId: string; evidenceCount: number }> {
    return this.prisma.$transaction(async (transaction) => {
      // 逐一校验灵感归属，任何跨租户 ID 直接拒绝。
      const inspirations = await transaction.inspirationItem.findMany({
        where: { id: { in: [...input.inspirationIds] }, tenantId },
        select: { id: true, title: true },
      })
      if (inspirations.length !== input.inspirationIds.length) {
        throw new Error('部分灵感不存在或不属于当前租户')
      }

      const opportunity = await transaction.opportunity.create({
        data: {
          tenantId,
          title: input.title,
          problem: input.problem,
          audience: input.audience,
          status: 'DRAFT',
        },
        select: { id: true },
      })

      await transaction.opportunityEvidence.createMany({
        data: inspirations.map((inspiration) => ({
          tenantId,
          opportunityId: opportunity.id,
          inspirationId: inspiration.id,
          evidenceType: 'INSPIRATION',
          summary: inspiration.title,
        })),
      })

      return { opportunityId: opportunity.id, evidenceCount: inspirations.length }
    })
  }

  async list(tenantId: string, limit: number): Promise<OpportunitySummary[]> {
    const rows = await this.prisma.opportunity.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        title: true,
        status: true,
        score: true,
        createdAt: true,
        _count: { select: { evidence: true } },
      },
    })
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      status: coerceStatus(row.status),
      score: row.score,
      evidenceCount: row._count.evidence,
      createdAt: row.createdAt,
    }))
  }

  async getDetail(tenantId: string, opportunityId: string): Promise<OpportunityDetail | null> {
    const row = await this.prisma.opportunity.findFirst({
      where: { id: opportunityId, tenantId },
      select: {
        id: true,
        title: true,
        problem: true,
        audience: true,
        status: true,
        score: true,
        createdAt: true,
        evidence: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            evidenceType: true,
            summary: true,
            inspirationId: true,
            inspiration: {
              select: {
                sourceProductId: true,
                sourceProduct: {
                  select: {
                    brand: { select: { name: true } },
                    snapshots: { orderBy: { observedAt: 'desc' }, take: 1, select: { payload: true } },
                  },
                },
              },
            },
          },
        },
      },
    })
    if (!row) return null

    const firstImage = (payload: unknown): string | null => {
      if (payload && typeof payload === 'object' && 'imageUrls' in payload) {
        const imgs = (payload as { imageUrls?: unknown }).imageUrls
        if (Array.isArray(imgs) && typeof imgs[0] === 'string' && imgs[0]) return imgs[0]
      }
      return null
    }

    return {
      id: row.id,
      title: row.title,
      problem: row.problem,
      audience: row.audience,
      status: coerceStatus(row.status),
      score: row.score,
      createdAt: row.createdAt,
      evidence: row.evidence.map((evidence) => ({
        id: evidence.id,
        evidenceType: evidence.evidenceType,
        summary: evidence.summary,
        inspirationId: evidence.inspirationId,
        sourceProductId: evidence.inspiration?.sourceProductId ?? null,
        brandName: evidence.inspiration?.sourceProduct?.brand.name ?? null,
        imageUrl: firstImage(evidence.inspiration?.sourceProduct?.snapshots[0]?.payload),
      })),
    }
  }

  async getStatus(tenantId: string, opportunityId: string): Promise<OpportunityStatus | null> {
    const row = await this.prisma.opportunity.findFirst({
      where: { id: opportunityId, tenantId },
      select: { status: true },
    })
    return row ? coerceStatus(row.status) : null
  }

  async updateStatus(
    tenantId: string,
    opportunityId: string,
    toStatus: OpportunityStatus,
  ): Promise<void> {
    // updateMany 带 tenantId，避免跨租户写入。
    const result = await this.prisma.opportunity.updateMany({
      where: { id: opportunityId, tenantId },
      data: { status: toStatus },
    })
    if (result.count === 0) throw new Error('机会不存在或不属于当前租户')
  }

  async updateScore(tenantId: string, opportunityId: string, score: number): Promise<void> {
    const result = await this.prisma.opportunity.updateMany({
      where: { id: opportunityId, tenantId },
      data: { score },
    })
    if (result.count === 0) throw new Error('机会不存在或不属于当前租户')
  }
}
