import type { SampleStatus } from './sample-state'

/**
 * 样品领域契约。样品是独立对象，每个版本明确引用一个供应商、一个冻结的产品定义版本
 * 和一个冻结的 BOM 版本（避免使用错误资料）。评审结论与问题记录在 review 中。
 */

export interface CreateSampleInput {
  supplierId: string
  definitionVersionId: string
  bomVersionId: string
}

export interface SampleReview {
  conclusion: string
  issues: string[]
}

export interface SampleView {
  id: string
  version: number
  status: SampleStatus
  supplierId: string
  supplierName: string
  definitionVersion: number | null
  bomVersion: number | null
  review: SampleReview | null
  createdAt: Date
}

export interface SampleRepository {
  /** 建样品：校验供应商/定义/BOM 均属该项目租户，且定义与 BOM 均为 FROZEN。 */
  createSample(
    tenantId: string,
    projectId: string,
    input: CreateSampleInput,
  ): Promise<{ sampleId: string; version: number }>
  getStatus(tenantId: string, sampleId: string): Promise<SampleStatus | null>
  updateStatus(tenantId: string, sampleId: string, toStatus: SampleStatus): Promise<void>
  setReview(tenantId: string, sampleId: string, review: SampleReview): Promise<void>
  listByProject(tenantId: string, projectId: string): Promise<SampleView[]>
  /** 项目下是否存在已批准样品（供量产门禁使用）。 */
  approvedSampleId(tenantId: string, projectId: string): Promise<string | null>
}
