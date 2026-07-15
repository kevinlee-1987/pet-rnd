import type { ConceptStatus } from './concept-state'

/**
 * 概念领域契约。概念从「已批准的机会」派生，拥有版本化的 ConceptVersion。
 * 概念评审状态受状态机约束；只有 APPROVED 概念可转为开发项目。
 * 所有操作按租户强制隔离。
 */

export interface ConceptVersionContent {
  summary: string
  [key: string]: unknown
}

export interface CreateConceptInput {
  opportunityId: string
  title: string
  content: ConceptVersionContent
}

export interface ConceptVersionView {
  id: string
  version: number
  status: string
  content: ConceptVersionContent
  createdAt: Date
}

export interface ConceptSummary {
  id: string
  title: string
  status: ConceptStatus
  opportunityId: string
  versionCount: number
  latestVersion: number | null
  createdAt: Date
}

export interface ConceptDetail {
  id: string
  title: string
  status: ConceptStatus
  opportunityId: string
  createdAt: Date
  versions: ConceptVersionView[]
}

export interface ConceptRepository {
  /** 从 APPROVED 机会创建概念（含 v1 版本）；机会非 APPROVED 或跨租户则拒绝。 */
  createFromApprovedOpportunity(
    tenantId: string,
    input: CreateConceptInput,
  ): Promise<{ conceptId: string; versionId: string }>
  addVersion(
    tenantId: string,
    conceptId: string,
    content: ConceptVersionContent,
  ): Promise<{ versionId: string; version: number }>
  list(tenantId: string, limit: number): Promise<ConceptSummary[]>
  getDetail(tenantId: string, conceptId: string): Promise<ConceptDetail | null>
  getStatus(tenantId: string, conceptId: string): Promise<ConceptStatus | null>
  updateStatus(tenantId: string, conceptId: string, toStatus: ConceptStatus): Promise<void>
}
