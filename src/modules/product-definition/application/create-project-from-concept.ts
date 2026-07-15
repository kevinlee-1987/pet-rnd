import type { AuditSink } from '@/infrastructure/audit/audit-event'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import type { ProjectConversionStore } from '../domain/project'

export interface CreateProjectFromConceptRequest {
  conceptId: string
  code: string
  name: string
}

/**
 * 从「已批准的概念」创建开发项目。
 * 闸门（对齐 PRD「只有获批概念可转换成正式开发项目」）：
 * - 概念必须存在、属于当前租户、状态为 APPROVED；
 * - 概念必须至少有一个版本，转换时冻结该版本作为 approvedConceptVersion；
 * - 转换成功后概念状态置为 CONVERTED_TO_PROJECT，项目起始状态 PLANNING。
 */
export class CreateProjectFromConceptService {
  constructor(
    private readonly store: ProjectConversionStore,
    private readonly auditSink: AuditSink,
  ) {}

  async execute(
    context: AuthContext,
    request: CreateProjectFromConceptRequest,
  ): Promise<{ projectId: string }> {
    assertAuthorized(context, 'project.write')

    const conceptId = request.conceptId.trim()
    const code = request.code.trim()
    const name = request.name.trim()
    if (!conceptId) throw new Error('概念 ID 不能为空')
    if (!code) throw new Error('项目编号不能为空')
    if (!name) throw new Error('项目名称不能为空')

    const concept = await this.store.loadConcept(context.tenantId, conceptId)
    if (!concept) throw new Error('概念不存在或不属于当前租户')
    if (concept.status !== 'APPROVED') throw new Error('只有已批准的概念才能转为开发项目')
    if (!concept.latestVersionId) throw new Error('概念还没有版本，无法转为项目')

    const result = await this.store.convert(context.tenantId, {
      conceptId,
      versionId: concept.latestVersionId,
      code,
      name,
    })

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'project.create-from-concept',
        entityType: 'DevelopmentProject',
        entityId: result.projectId,
        metadata: { conceptId, approvedConceptVersionId: concept.latestVersionId, code },
      }),
    )
    return result
  }
}
