import type { Prisma, PrismaClient } from '@prisma/client'
import type {
  ConceptDetail,
  ConceptRepository,
  ConceptSummary,
  ConceptVersionContent,
  CreateConceptInput,
} from '../domain/concept'
import { isConceptStatus, type ConceptStatus } from '../domain/concept-state'

function coerceStatus(value: string): ConceptStatus {
  return isConceptStatus(value) ? value : 'DRAFT'
}

function coerceContent(value: Prisma.JsonValue): ConceptVersionContent {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>
    return { summary: typeof record.summary === 'string' ? record.summary : '', ...record }
  }
  return { summary: '' }
}

export class PrismaConceptRepository implements ConceptRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createFromApprovedOpportunity(
    tenantId: string,
    input: CreateConceptInput,
  ): Promise<{ conceptId: string; versionId: string }> {
    return this.prisma.$transaction(async (transaction) => {
      const opportunity = await transaction.opportunity.findFirst({
        where: { id: input.opportunityId, tenantId },
        select: { id: true, status: true },
      })
      if (!opportunity) throw new Error('机会不存在或不属于当前租户')
      if (opportunity.status !== 'APPROVED') throw new Error('只有已批准的机会才能创建概念')

      const concept = await transaction.productConcept.create({
        data: {
          tenantId,
          opportunityId: opportunity.id,
          title: input.title,
          status: 'DRAFT',
        },
        select: { id: true },
      })

      const version = await transaction.conceptVersion.create({
        data: {
          tenantId,
          conceptId: concept.id,
          version: 1,
          status: 'DRAFT',
          content: input.content as unknown as Prisma.InputJsonValue,
        },
        select: { id: true },
      })

      return { conceptId: concept.id, versionId: version.id }
    })
  }

  async addVersion(
    tenantId: string,
    conceptId: string,
    content: ConceptVersionContent,
  ): Promise<{ versionId: string; version: number }> {
    return this.prisma.$transaction(async (transaction) => {
      const concept = await transaction.productConcept.findFirst({
        where: { id: conceptId, tenantId },
        select: { id: true },
      })
      if (!concept) throw new Error('概念不存在或不属于当前租户')

      const max = await transaction.conceptVersion.aggregate({
        where: { conceptId },
        _max: { version: true },
      })
      const nextVersion = (max._max.version ?? 0) + 1

      const version = await transaction.conceptVersion.create({
        data: {
          tenantId,
          conceptId,
          version: nextVersion,
          status: 'DRAFT',
          content: content as unknown as Prisma.InputJsonValue,
        },
        select: { id: true },
      })

      return { versionId: version.id, version: nextVersion }
    })
  }

  async list(tenantId: string, limit: number): Promise<ConceptSummary[]> {
    const rows = await this.prisma.productConcept.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        title: true,
        status: true,
        opportunityId: true,
        createdAt: true,
        _count: { select: { versions: true } },
        versions: { orderBy: { version: 'desc' }, take: 1, select: { version: true } },
      },
    })
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      status: coerceStatus(row.status),
      opportunityId: row.opportunityId,
      versionCount: row._count.versions,
      latestVersion: row.versions[0]?.version ?? null,
      createdAt: row.createdAt,
    }))
  }

  async getDetail(tenantId: string, conceptId: string): Promise<ConceptDetail | null> {
    const row = await this.prisma.productConcept.findFirst({
      where: { id: conceptId, tenantId },
      select: {
        id: true,
        title: true,
        status: true,
        opportunityId: true,
        createdAt: true,
        versions: {
          orderBy: { version: 'asc' },
          select: { id: true, version: true, status: true, content: true, createdAt: true },
        },
      },
    })
    if (!row) return null

    return {
      id: row.id,
      title: row.title,
      status: coerceStatus(row.status),
      opportunityId: row.opportunityId,
      createdAt: row.createdAt,
      versions: row.versions.map((version) => ({
        id: version.id,
        version: version.version,
        status: version.status,
        content: coerceContent(version.content),
        createdAt: version.createdAt,
      })),
    }
  }

  async getStatus(tenantId: string, conceptId: string): Promise<ConceptStatus | null> {
    const row = await this.prisma.productConcept.findFirst({
      where: { id: conceptId, tenantId },
      select: { status: true },
    })
    return row ? coerceStatus(row.status) : null
  }

  async updateStatus(tenantId: string, conceptId: string, toStatus: ConceptStatus): Promise<void> {
    const result = await this.prisma.productConcept.updateMany({
      where: { id: conceptId, tenantId },
      data: { status: toStatus },
    })
    if (result.count === 0) throw new Error('概念不存在或不属于当前租户')
  }
}
