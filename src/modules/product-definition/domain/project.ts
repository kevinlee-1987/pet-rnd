import type { ProjectStatus } from './project-state'

/**
 * 开发项目读取契约 + 从概念转项目的契约。
 * 项目从「已批准的概念」转换而来，引用被冻结的概念版本作为 approvedConceptVersion。
 */

export interface ProjectSummary {
  id: string
  code: string
  name: string
  status: ProjectStatus
  conceptId: string | null
  createdAt: Date
}

export interface ProjectDetail {
  id: string
  code: string
  name: string
  status: ProjectStatus
  confidentiality: string
  conceptId: string | null
  conceptTitle: string | null
  approvedConceptVersionId: string | null
  createdAt: Date
}

export interface ProjectReadRepository {
  list(tenantId: string, limit: number): Promise<ProjectSummary[]>
  getDetail(tenantId: string, projectId: string): Promise<ProjectDetail | null>
}

/** 概念转项目的持久化端口，事务在实现内完成。 */
export interface ConceptConversionSource {
  status: string
  latestVersionId: string | null
}

export interface ProjectConversionStore {
  loadConcept(tenantId: string, conceptId: string): Promise<ConceptConversionSource | null>
  convert(
    tenantId: string,
    input: { conceptId: string; versionId: string; code: string; name: string },
  ): Promise<{ projectId: string }>
}
