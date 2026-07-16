import type { AuditSink } from '@/infrastructure/audit/audit-event'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import type { ConceptRepository, ConceptVersionContent } from '../domain/concept'
import { assertConceptTransition, conceptHappyPath, type ConceptStatus } from '../domain/concept-state'

export interface CreateConceptRequest {
  opportunityId: string
  title: string
  summary: string
}

export interface AddConceptVersionRequest {
  summary: string
}

/**
 * 概念应用服务。写操作要求 concept.generate 能力并写审计。
 * 概念创建要求来源机会已 APPROVED（由仓储在事务内校验）；评审流转经状态机校验。
 */
export class ConceptService {
  constructor(
    private readonly concepts: ConceptRepository,
    private readonly auditSink: AuditSink,
  ) {}

  async createFromOpportunity(
    context: AuthContext,
    request: CreateConceptRequest,
  ): Promise<{ conceptId: string; versionId: string }> {
    assertAuthorized(context, 'concept.generate')

    const title = request.title.trim()
    const summary = request.summary.trim()
    if (!request.opportunityId.trim()) throw new Error('机会 ID 不能为空')
    if (!title) throw new Error('概念标题不能为空')
    if (!summary) throw new Error('概念说明不能为空')

    const content: ConceptVersionContent = { summary }
    const result = await this.concepts.createFromApprovedOpportunity(context.tenantId, {
      opportunityId: request.opportunityId.trim(),
      title,
      content,
    })

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'concept.create-from-opportunity',
        entityType: 'ProductConcept',
        entityId: result.conceptId,
        metadata: { opportunityId: request.opportunityId.trim(), title, versionId: result.versionId },
      }),
    )
    return result
  }

  async addVersion(
    context: AuthContext,
    conceptId: string,
    request: AddConceptVersionRequest,
  ): Promise<{ versionId: string; version: number }> {
    assertAuthorized(context, 'concept.generate')

    const summary = request.summary.trim()
    if (!conceptId.trim()) throw new Error('概念 ID 不能为空')
    if (!summary) throw new Error('版本说明不能为空')

    const result = await this.concepts.addVersion(context.tenantId, conceptId, { summary })

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'concept.add-version',
        entityType: 'ProductConcept',
        entityId: conceptId,
        metadata: { versionId: result.versionId, version: result.version },
      }),
    )
    return result
  }

  async changeStatus(context: AuthContext, conceptId: string, toStatus: ConceptStatus): Promise<void> {
    assertAuthorized(context, 'concept.generate')

    const current = await this.concepts.getStatus(context.tenantId, conceptId)
    if (!current) throw new Error('概念不存在或不属于当前租户')

    assertConceptTransition(current, toStatus)
    await this.concepts.updateStatus(context.tenantId, conceptId, toStatus)

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'concept.transition',
        entityType: 'ProductConcept',
        entityId: conceptId,
        metadata: { fromStatus: current, toStatus },
      }),
    )
  }

  /** 沿 happy-path 一键推进到目标态(逐步 changeStatus,每步过状态机+审计)。 */
  async advanceTo(context: AuthContext, conceptId: string, target: ConceptStatus): Promise<void> {
    assertAuthorized(context, 'concept.generate')
    const current = await this.concepts.getStatus(context.tenantId, conceptId)
    if (!current) throw new Error('概念不存在或不属于当前租户')
    const path = conceptHappyPath(current, target)
    if (path.length === 0) throw new Error(`无法从 ${current} 一键推进到 ${target}`)
    for (const next of path) {
      await this.changeStatus(context, conceptId, next)
    }
  }
}
