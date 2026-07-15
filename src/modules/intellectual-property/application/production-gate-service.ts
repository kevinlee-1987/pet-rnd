import type { PrismaClient } from '@prisma/client'
import { evaluateProductionGate, type IPRiskLevel } from '../domain/production-gate'

export interface GateSignals {
  approvedConceptVersionId: string | null
  frozenDefinitionVersionId: string | null
  frozenBomVersionId: string | null
  approvedFinalSampleId: string | null
  requiredTestsPassed: boolean
  ownershipComplete: boolean
  ipClearanceId: string | null
  openRiskLevels: IPRiskLevel[]
}

export interface GateEvaluation {
  allowed: boolean
  reasons: string[]
  signals: GateSignals
}

/**
 * 量产就绪门禁评估:跨模块汇总 8 项信号,交给领域 evaluateProductionGate 判定。
 * 测试通过 / 权属完整两项无独立模型,由项目上的签核开关(testsPassed / ownershipComplete)提供。
 */
export class ProductionGateService {
  constructor(private readonly prisma: PrismaClient) {}

  async evaluate(tenantId: string, projectId: string): Promise<GateEvaluation | null> {
    const project = await this.prisma.developmentProject.findFirst({
      where: { id: projectId, tenantId },
      select: { approvedConceptVersionId: true, testsPassed: true, ownershipComplete: true },
    })
    if (!project) return null

    const [frozenDef, frozenBom, approvedSample, clearance, openRisks] = await Promise.all([
      this.prisma.productDefinitionVersion.findFirst({
        where: { projectId, tenantId, status: 'FROZEN' },
        select: { id: true },
      }),
      this.prisma.bomVersion.findFirst({
        where: { projectId, tenantId, status: 'FROZEN' },
        select: { id: true },
      }),
      this.prisma.sample.findFirst({
        where: { projectId, tenantId, status: 'APPROVED' },
        orderBy: { version: 'desc' },
        select: { id: true },
      }),
      this.prisma.iPClearance.findFirst({
        where: { projectId, tenantId },
        orderBy: { reviewedAt: 'desc' },
        select: { id: true },
      }),
      this.prisma.iPRiskCase.findMany({
        where: { projectId, tenantId, status: { notIn: ['ACCEPTED', 'CLEARED'] } },
        select: { level: true },
      }),
    ])

    const signals: GateSignals = {
      approvedConceptVersionId: project.approvedConceptVersionId,
      frozenDefinitionVersionId: frozenDef?.id ?? null,
      frozenBomVersionId: frozenBom?.id ?? null,
      approvedFinalSampleId: approvedSample?.id ?? null,
      requiredTestsPassed: project.testsPassed,
      ownershipComplete: project.ownershipComplete,
      ipClearanceId: clearance?.id ?? null,
      openRiskLevels: openRisks.map((risk) => risk.level as IPRiskLevel),
    }

    const result = evaluateProductionGate({
      approvedConceptVersionId: signals.approvedConceptVersionId ?? undefined,
      frozenDefinitionVersionId: signals.frozenDefinitionVersionId ?? undefined,
      frozenBomVersionId: signals.frozenBomVersionId ?? undefined,
      approvedFinalSampleId: signals.approvedFinalSampleId ?? undefined,
      requiredTestsPassed: signals.requiredTestsPassed,
      ownershipComplete: signals.ownershipComplete,
      ipClearanceId: signals.ipClearanceId ?? undefined,
      openRiskLevels: signals.openRiskLevels,
    })

    return { allowed: result.allowed, reasons: result.reasons, signals }
  }
}
