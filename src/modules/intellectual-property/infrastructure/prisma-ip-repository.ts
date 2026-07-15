import { Prisma, type PrismaClient } from '@prisma/client'
import type { IPRiskLevel } from '../domain/production-gate'
import {
  isRiskStatus,
  type AssessRiskInput,
  type IPClearanceView,
  type IPRepository,
  type IPRiskView,
  type RecordClearanceInput,
  type RiskStatus,
} from '../domain/ip-risk'

function coerceStatus(value: string): RiskStatus {
  return isRiskStatus(value) ? value : 'OPEN'
}

export class PrismaIPRepository implements IPRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async projectExists(tenantId: string, projectId: string): Promise<boolean> {
    const row = await this.prisma.developmentProject.findFirst({
      where: { id: projectId, tenantId },
      select: { id: true },
    })
    return row !== null
  }

  async createRisk(
    tenantId: string,
    projectId: string,
    input: AssessRiskInput,
    score: number,
    level: IPRiskLevel,
  ): Promise<{ riskId: string; level: IPRiskLevel }> {
    const created = await this.prisma.iPRiskCase.create({
      data: {
        tenantId,
        projectId,
        sampleId: input.sampleId ?? null,
        category: input.category,
        jurisdictions: input.jurisdictions,
        description: input.description,
        severity: input.severity,
        likelihood: input.likelihood,
        score,
        level,
        status: 'OPEN',
        ownerId: input.ownerId ?? null,
      },
      select: { id: true },
    })
    return { riskId: created.id, level }
  }

  async getRiskStatus(tenantId: string, riskId: string): Promise<RiskStatus | null> {
    const row = await this.prisma.iPRiskCase.findFirst({
      where: { id: riskId, tenantId },
      select: { status: true },
    })
    return row ? coerceStatus(row.status) : null
  }

  async updateRiskStatus(tenantId: string, riskId: string, toStatus: RiskStatus): Promise<void> {
    const result = await this.prisma.iPRiskCase.updateMany({
      where: { id: riskId, tenantId },
      data: { status: toStatus },
    })
    if (result.count === 0) throw new Error('风险事项不存在或不属于当前租户')
  }

  async listRisks(tenantId: string, projectId: string): Promise<IPRiskView[]> {
    const rows = await this.prisma.iPRiskCase.findMany({
      where: { tenantId, projectId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        category: true,
        jurisdictions: true,
        description: true,
        severity: true,
        likelihood: true,
        score: true,
        level: true,
        status: true,
        createdAt: true,
      },
    })
    return rows.map((row) => ({
      id: row.id,
      category: row.category,
      jurisdictions: row.jurisdictions,
      description: row.description,
      severity: row.severity,
      likelihood: row.likelihood,
      score: row.score,
      level: row.level as IPRiskLevel,
      status: coerceStatus(row.status),
      createdAt: row.createdAt,
    }))
  }

  async openRiskLevels(tenantId: string, projectId: string): Promise<IPRiskLevel[]> {
    const rows = await this.prisma.iPRiskCase.findMany({
      where: { tenantId, projectId, status: { notIn: ['ACCEPTED', 'CLEARED'] } },
      select: { level: true },
    })
    return rows.map((row) => row.level as IPRiskLevel)
  }

  async createClearance(
    tenantId: string,
    projectId: string,
    input: RecordClearanceInput,
  ): Promise<{ clearanceId: string }> {
    const created = await this.prisma.iPClearance.create({
      data: {
        tenantId,
        projectId,
        jurisdictions: input.jurisdictions,
        scope: input.scope as Prisma.InputJsonValue,
        conclusion: input.conclusion,
        reviewerId: input.reviewerId,
        expiresAt: input.expiresAt ?? null,
      },
      select: { id: true },
    })
    return { clearanceId: created.id }
  }

  async listClearances(tenantId: string, projectId: string): Promise<IPClearanceView[]> {
    const rows = await this.prisma.iPClearance.findMany({
      where: { tenantId, projectId },
      orderBy: { reviewedAt: 'desc' },
      select: { id: true, jurisdictions: true, conclusion: true, reviewerId: true, reviewedAt: true, expiresAt: true },
    })
    return rows.map((row) => ({
      id: row.id,
      jurisdictions: row.jurisdictions,
      conclusion: row.conclusion,
      reviewerId: row.reviewerId,
      reviewedAt: row.reviewedAt,
      expiresAt: row.expiresAt,
    }))
  }

  async latestClearanceId(tenantId: string, projectId: string): Promise<string | null> {
    const row = await this.prisma.iPClearance.findFirst({
      where: { tenantId, projectId },
      orderBy: { reviewedAt: 'desc' },
      select: { id: true },
    })
    return row?.id ?? null
  }
}
