import type { OpportunityStatus } from './opportunity-state'

/**
 * 机会领域契约。机会把多个灵感/证据组合起来，说明「为什么开发」。
 * 所有操作按租户强制隔离；证据引用的灵感必须属于同一租户。
 */

export interface CreateOpportunityInput {
  title: string
  problem: string
  audience?: string
  inspirationIds: readonly string[]
}

export interface OpportunityEvidenceView {
  id: string
  evidenceType: string
  summary: string
  inspirationId: string | null
  sourceProductId: string | null
  brandName: string | null
  imageUrl: string | null
}

export interface OpportunitySummary {
  id: string
  title: string
  status: OpportunityStatus
  score: number | null
  evidenceCount: number
  createdAt: Date
}

export interface OpportunityDetail {
  id: string
  title: string
  problem: string
  audience: string | null
  status: OpportunityStatus
  score: number | null
  createdAt: Date
  evidence: OpportunityEvidenceView[]
}

export interface OpportunityRepository {
  createFromInspirations(
    tenantId: string,
    input: CreateOpportunityInput,
  ): Promise<{ opportunityId: string; evidenceCount: number }>
  list(tenantId: string, limit: number): Promise<OpportunitySummary[]>
  getDetail(tenantId: string, opportunityId: string): Promise<OpportunityDetail | null>
  /** 读当前状态用于状态机校验；不存在或跨租户返回 null。 */
  getStatus(tenantId: string, opportunityId: string): Promise<OpportunityStatus | null>
  updateStatus(tenantId: string, opportunityId: string, toStatus: OpportunityStatus): Promise<void>
  updateScore(tenantId: string, opportunityId: string, score: number): Promise<void>
}
