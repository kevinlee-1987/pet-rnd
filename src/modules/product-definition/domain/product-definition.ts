import type { DefinitionVersionStatus } from './definition-version-state'

/**
 * 产品定义（规格 + 开发 Brief）版本化契约。每个版本归属一个开发项目，
 * 冻结后不可修改，只能创建新版本；冻结新版本时把同项目其它 FROZEN 版本置为 SUPERSEDED，
 * 保证任一时刻至多一个「当前冻结定义」。
 */

export interface DefinitionContent {
  brief: string
  specification: string
}

export interface CreateDefinitionInput {
  projectId: string
  content: DefinitionContent
}

export interface DefinitionVersionView {
  id: string
  version: number
  status: DefinitionVersionStatus
  content: DefinitionContent
  createdAt: Date
}

export interface ProductDefinitionRepository {
  /** 校验项目属于该租户。 */
  projectExists(tenantId: string, projectId: string): Promise<boolean>
  createVersion(
    tenantId: string,
    input: CreateDefinitionInput,
  ): Promise<{ definitionId: string; version: number }>
  /** 冻结一个 DRAFT 版本，并把同项目其它 FROZEN 版本置为 SUPERSEDED。 */
  freezeVersion(
    tenantId: string,
    definitionId: string,
  ): Promise<{ definitionId: string; version: number; superseded: number }>
  listByProject(tenantId: string, projectId: string): Promise<DefinitionVersionView[]>
  getStatus(tenantId: string, definitionId: string): Promise<DefinitionVersionStatus | null>
}
