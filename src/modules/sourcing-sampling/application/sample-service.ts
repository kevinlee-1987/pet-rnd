import type { AuditSink } from '@/infrastructure/audit/audit-event'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import type { CreateSampleInput, SampleRepository, SampleReview } from '../domain/sample'
import { assertSampleTransition, isSampleStatus, type SampleStatus } from '../domain/sample-state'

export interface CreateSampleRequest {
  supplierId: string
  definitionVersionId: string
  bomVersionId: string
}

export interface ReviewRequest {
  conclusion: string
  issues?: string[]
}

/**
 * 样品应用服务。写操作要求 sample.write 能力并写审计。
 * 建样品必须引用冻结的产品定义与冻结的 BOM（由仓储在事务内校验）；流转经状态机校验。
 */
export class SampleService {
  constructor(
    private readonly samples: SampleRepository,
    private readonly auditSink: AuditSink,
  ) {}

  async createSample(
    context: AuthContext,
    projectId: string,
    request: CreateSampleRequest,
  ): Promise<{ sampleId: string; version: number }> {
    assertAuthorized(context, 'sample.write')

    const pid = projectId.trim()
    const input: CreateSampleInput = {
      supplierId: request.supplierId.trim(),
      definitionVersionId: request.definitionVersionId.trim(),
      bomVersionId: request.bomVersionId.trim(),
    }
    if (!pid) throw new Error('项目 ID 不能为空')
    if (!input.supplierId) throw new Error('供应商不能为空')
    if (!input.definitionVersionId) throw new Error('产品定义版本不能为空')
    if (!input.bomVersionId) throw new Error('BOM 版本不能为空')

    const result = await this.samples.createSample(context.tenantId, pid, input)

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'sample.create',
        entityType: 'Sample',
        entityId: result.sampleId,
        metadata: { projectId: pid, version: result.version, ...input },
      }),
    )
    return result
  }

  async changeStatus(context: AuthContext, sampleId: string, toStatus: SampleStatus): Promise<void> {
    assertAuthorized(context, 'sample.write')
    if (!isSampleStatus(toStatus)) throw new Error('非法的样品状态')

    const current = await this.samples.getStatus(context.tenantId, sampleId)
    if (!current) throw new Error('样品不存在或不属于当前租户')

    assertSampleTransition(current, toStatus)
    await this.samples.updateStatus(context.tenantId, sampleId, toStatus)

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'sample.transition',
        entityType: 'Sample',
        entityId: sampleId,
        metadata: { fromStatus: current, toStatus },
      }),
    )
  }

  async recordReview(context: AuthContext, sampleId: string, request: ReviewRequest): Promise<void> {
    assertAuthorized(context, 'sample.write')
    const conclusion = request.conclusion.trim()
    if (!conclusion) throw new Error('评审结论不能为空')

    const current = await this.samples.getStatus(context.tenantId, sampleId)
    if (!current) throw new Error('样品不存在或不属于当前租户')

    const review: SampleReview = {
      conclusion,
      issues: (request.issues ?? []).map((issue) => issue.trim()).filter(Boolean),
    }
    await this.samples.setReview(context.tenantId, sampleId, review)

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'sample.review',
        entityType: 'Sample',
        entityId: sampleId,
        metadata: { conclusion, issueCount: review.issues.length },
      }),
    )
  }
}
