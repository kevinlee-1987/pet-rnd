import type { AuditSink } from '@/infrastructure/audit/audit-event'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import type { IPRiskLevel } from '../domain/production-gate'
import {
  assertRiskTransition,
  assertScoreInputs,
  isRiskStatus,
  riskLevel,
  riskScore,
  type AssessRiskInput,
  type IPRepository,
  type RecordClearanceInput,
  type RiskStatus,
} from '../domain/ip-risk'

export interface AssessRiskRequest {
  category: string
  jurisdictions: string[]
  description: string
  severity: number
  likelihood: number
  sampleId?: string
  ownerId?: string
}

export interface ClearanceRequest {
  jurisdictions: string[]
  scope?: Readonly<Record<string, unknown>>
  conclusion: string
  expiresAt?: string
}

/**
 * 知识产权应用服务。写操作要求 ip.review 能力并写审计。
 * 风险等级由严重度×可能性推导；风险状态流转与门禁语义由领域层保证。
 */
export class IPService {
  constructor(
    private readonly ip: IPRepository,
    private readonly auditSink: AuditSink,
  ) {}

  async assessRisk(
    context: AuthContext,
    projectId: string,
    request: AssessRiskRequest,
  ): Promise<{ riskId: string; level: IPRiskLevel }> {
    assertAuthorized(context, 'ip.review')

    const pid = projectId.trim()
    const category = request.category.trim()
    const description = request.description.trim()
    if (!pid) throw new Error('项目 ID 不能为空')
    if (!category) throw new Error('风险类别不能为空')
    if (!description) throw new Error('风险描述不能为空')
    assertScoreInputs(request.severity, request.likelihood)

    if (!(await this.ip.projectExists(context.tenantId, pid))) {
      throw new Error('项目不存在或不属于当前租户')
    }

    const score = riskScore(request.severity, request.likelihood)
    const level = riskLevel(score)
    const input: AssessRiskInput = {
      category,
      jurisdictions: (request.jurisdictions ?? []).map((j) => j.trim()).filter(Boolean),
      description,
      severity: request.severity,
      likelihood: request.likelihood,
      sampleId: request.sampleId?.trim() ? request.sampleId.trim() : undefined,
      ownerId: request.ownerId?.trim() ? request.ownerId.trim() : undefined,
    }

    const result = await this.ip.createRisk(context.tenantId, pid, input, score, level)

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'ip.risk.assess',
        entityType: 'IPRiskCase',
        entityId: result.riskId,
        metadata: { projectId: pid, category, score, level },
      }),
    )
    return result
  }

  async changeRiskStatus(context: AuthContext, riskId: string, toStatus: RiskStatus): Promise<void> {
    assertAuthorized(context, 'ip.review')
    if (!isRiskStatus(toStatus)) throw new Error('非法的风险状态')

    const current = await this.ip.getRiskStatus(context.tenantId, riskId)
    if (!current) throw new Error('风险事项不存在或不属于当前租户')

    assertRiskTransition(current, toStatus)
    await this.ip.updateRiskStatus(context.tenantId, riskId, toStatus)

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'ip.risk.transition',
        entityType: 'IPRiskCase',
        entityId: riskId,
        metadata: { fromStatus: current, toStatus },
      }),
    )
  }

  async recordClearance(
    context: AuthContext,
    projectId: string,
    request: ClearanceRequest,
  ): Promise<{ clearanceId: string }> {
    assertAuthorized(context, 'ip.review')

    const pid = projectId.trim()
    const conclusion = request.conclusion.trim()
    if (!pid) throw new Error('项目 ID 不能为空')
    if (!conclusion) throw new Error('放行结论不能为空')

    if (!(await this.ip.projectExists(context.tenantId, pid))) {
      throw new Error('项目不存在或不属于当前租户')
    }

    const input: RecordClearanceInput = {
      jurisdictions: (request.jurisdictions ?? []).map((j) => j.trim()).filter(Boolean),
      scope: request.scope ?? {},
      conclusion,
      reviewerId: context.userId,
      expiresAt: request.expiresAt ? new Date(request.expiresAt) : undefined,
    }
    const result = await this.ip.createClearance(context.tenantId, pid, input)

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'ip.clearance.record',
        entityType: 'IPClearance',
        entityId: result.clearanceId,
        metadata: { projectId: pid, jurisdictions: input.jurisdictions },
      }),
    )
    return result
  }
}
