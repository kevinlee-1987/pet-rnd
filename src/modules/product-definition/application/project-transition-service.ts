import type { Prisma, PrismaClient, ProjectStatus } from '@prisma/client'
import type { AuditSink } from '@/infrastructure/audit/audit-event'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import { assertTenantRecord } from '@/infrastructure/prisma/tenant-guard'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import { ProductionGateService } from '@/modules/intellectual-property/application/production-gate-service'
import { assertProjectTransition } from '../domain/project-state'

export interface TransitionProjectInput {
  projectId: string
  toStatus: ProjectStatus
  reason?: string
  metadata?: Readonly<Record<string, unknown>>
}

export class ProjectTransitionService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly auditSink: AuditSink,
  ) {}

  async transition(context: AuthContext, input: TransitionProjectInput): Promise<void> {
    assertAuthorized(context, 'project.write')

    const project = assertTenantRecord(
      context,
      await this.prisma.developmentProject.findFirst({
        where: { id: input.projectId, tenantId: context.tenantId },
        select: { id: true, tenantId: true, status: true },
      }),
    )

    assertProjectTransition(project.status, input.toStatus)

    // 量产就绪门禁:进入 PRODUCTION_READY 必须通过全部门禁,否则拒绝并返回缺失原因。
    if (input.toStatus === 'PRODUCTION_READY') {
      const gate = await new ProductionGateService(this.prisma).evaluate(context.tenantId, project.id)
      if (!gate) throw new Error('项目不存在或不属于当前租户')
      if (!gate.allowed) throw new Error(`未通过量产就绪门禁：${gate.reasons.join('；')}`)
    }

    await this.prisma.$transaction(async (transaction) => {
      await transaction.developmentProject.update({
        where: { id: project.id },
        data: { status: input.toStatus },
      })

      await transaction.stateTransitionLog.create({
        data: {
          tenantId: context.tenantId,
          projectId: project.id,
          actorId: context.userId,
          entityType: 'DevelopmentProject',
          entityId: project.id,
          fromStatus: project.status,
          toStatus: input.toStatus,
          reason: input.reason,
          metadata: input.metadata as Prisma.InputJsonValue | undefined,
        },
      })
    })

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'project.transition',
        entityType: 'DevelopmentProject',
        entityId: project.id,
        metadata: {
          fromStatus: project.status,
          toStatus: input.toStatus,
          reason: input.reason,
        },
      }),
    )
  }

  /** 门禁签核:确认测试通过 / 权属完整(无独立模型,由授权人在项目上签核)。 */
  async setGateFlags(
    context: AuthContext,
    projectId: string,
    flags: { testsPassed?: boolean; ownershipComplete?: boolean },
  ): Promise<void> {
    assertAuthorized(context, 'project.write')
    if (flags.testsPassed === undefined && flags.ownershipComplete === undefined) {
      throw new Error('请提供 testsPassed 或 ownershipComplete')
    }

    const result = await this.prisma.developmentProject.updateMany({
      where: { id: projectId, tenantId: context.tenantId },
      data: {
        ...(flags.testsPassed !== undefined ? { testsPassed: flags.testsPassed } : {}),
        ...(flags.ownershipComplete !== undefined ? { ownershipComplete: flags.ownershipComplete } : {}),
      },
    })
    if (result.count === 0) throw new Error('项目不存在或不属于当前租户')

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'project.gate-flags',
        entityType: 'DevelopmentProject',
        entityId: projectId,
        metadata: { ...flags },
      }),
    )
  }
}
