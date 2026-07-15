import type { AuditSink } from '@/infrastructure/audit/audit-event'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import type { ProductDefinitionRepository } from '../domain/product-definition'

export interface CreateDefinitionRequest {
  projectId: string
  brief: string
  specification: string
}

/**
 * 产品定义应用服务。写操作要求 project.write 能力并写审计。
 * 版本自增；冻结经领域状态机校验，且保证同项目至多一个当前冻结定义。
 */
export class ProductDefinitionService {
  constructor(
    private readonly definitions: ProductDefinitionRepository,
    private readonly auditSink: AuditSink,
  ) {}

  async createVersion(
    context: AuthContext,
    request: CreateDefinitionRequest,
  ): Promise<{ definitionId: string; version: number }> {
    assertAuthorized(context, 'project.write')

    const projectId = request.projectId.trim()
    const brief = request.brief.trim()
    const specification = request.specification.trim()
    if (!projectId) throw new Error('项目 ID 不能为空')
    if (!brief) throw new Error('开发 Brief 不能为空')
    if (!specification) throw new Error('规格不能为空')

    const exists = await this.definitions.projectExists(context.tenantId, projectId)
    if (!exists) throw new Error('项目不存在或不属于当前租户')

    const result = await this.definitions.createVersion(context.tenantId, {
      projectId,
      content: { brief, specification },
    })

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'product-definition.create-version',
        entityType: 'ProductDefinitionVersion',
        entityId: result.definitionId,
        metadata: { projectId, version: result.version },
      }),
    )
    return result
  }

  async freezeVersion(context: AuthContext, definitionId: string): Promise<void> {
    assertAuthorized(context, 'project.write')
    if (!definitionId.trim()) throw new Error('产品定义版本 ID 不能为空')

    const result = await this.definitions.freezeVersion(context.tenantId, definitionId.trim())

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'product-definition.freeze',
        entityType: 'ProductDefinitionVersion',
        entityId: result.definitionId,
        metadata: { version: result.version, superseded: result.superseded },
      }),
    )
  }
}
