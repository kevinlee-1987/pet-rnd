import type { AuditSink } from '@/infrastructure/audit/audit-event'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import type { CreateOpportunityInput, OpportunityRepository } from '../domain/opportunity'
import { assertOpportunityTransition, opportunityHappyPath, type OpportunityStatus } from '../domain/opportunity-state'

export interface CreateOpportunityRequest {
  title: string
  problem: string
  audience?: string
  inspirationIds: readonly string[]
}

const MIN_SCORE = 0
const MAX_SCORE = 100

/**
 * 机会应用服务。写操作要求 opportunity.write 能力并写审计。
 * 状态流转经领域状态机校验；评分限定 0–100 整数。
 */
export class OpportunityService {
  constructor(
    private readonly opportunities: OpportunityRepository,
    private readonly auditSink: AuditSink,
  ) {}

  async createFromInspirations(
    context: AuthContext,
    request: CreateOpportunityRequest,
  ): Promise<{ opportunityId: string; evidenceCount: number }> {
    assertAuthorized(context, 'opportunity.write')

    const title = request.title.trim()
    const problem = request.problem.trim()
    if (!title) throw new Error('机会标题不能为空')
    if (!problem) throw new Error('机会问题陈述不能为空')

    const inspirationIds = [...new Set(request.inspirationIds.map((id) => id.trim()).filter(Boolean))]
    if (inspirationIds.length === 0) throw new Error('至少需要引用一个灵感作为证据')

    const input: CreateOpportunityInput = {
      title,
      problem,
      audience: request.audience?.trim() ? request.audience.trim() : undefined,
      inspirationIds,
    }
    const result = await this.opportunities.createFromInspirations(context.tenantId, input)

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'opportunity.create-from-inspirations',
        entityType: 'Opportunity',
        entityId: result.opportunityId,
        metadata: { title, evidenceCount: result.evidenceCount, inspirationIds },
      }),
    )
    return result
  }

  async changeStatus(
    context: AuthContext,
    opportunityId: string,
    toStatus: OpportunityStatus,
  ): Promise<void> {
    assertAuthorized(context, 'opportunity.write')

    const current = await this.opportunities.getStatus(context.tenantId, opportunityId)
    if (!current) throw new Error('机会不存在或不属于当前租户')

    assertOpportunityTransition(current, toStatus)
    await this.opportunities.updateStatus(context.tenantId, opportunityId, toStatus)

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'opportunity.transition',
        entityType: 'Opportunity',
        entityId: opportunityId,
        metadata: { fromStatus: current, toStatus },
      }),
    )
  }

  /** 沿 happy-path 一键推进到目标态(逐步 changeStatus,每步都过状态机+审计)。减少逐态点击的仪式。 */
  async advanceTo(context: AuthContext, opportunityId: string, target: OpportunityStatus): Promise<void> {
    assertAuthorized(context, 'opportunity.write')
    const current = await this.opportunities.getStatus(context.tenantId, opportunityId)
    if (!current) throw new Error('机会不存在或不属于当前租户')
    const path = opportunityHappyPath(current, target)
    if (path.length === 0) throw new Error(`无法从 ${current} 一键推进到 ${target}`)
    for (const next of path) {
      await this.changeStatus(context, opportunityId, next)
    }
  }

  async setScore(context: AuthContext, opportunityId: string, score: number): Promise<void> {
    assertAuthorized(context, 'opportunity.write')

    if (!Number.isInteger(score) || score < MIN_SCORE || score > MAX_SCORE) {
      throw new Error(`评分必须是 ${MIN_SCORE}–${MAX_SCORE} 之间的整数`)
    }

    const current = await this.opportunities.getStatus(context.tenantId, opportunityId)
    if (!current) throw new Error('机会不存在或不属于当前租户')

    await this.opportunities.updateScore(context.tenantId, opportunityId, score)

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'opportunity.score',
        entityType: 'Opportunity',
        entityId: opportunityId,
        metadata: { score },
      }),
    )
  }
}
