import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { ConceptService } from '@/modules/innovation/application/concept-service'
import { PrismaConceptRepository } from '@/modules/innovation/infrastructure/prisma-concept-repository'
import { failFromError, getServerAuthContext } from '../../../_shared/auth'
import { ok } from '../../../_shared/json'

export const dynamic = 'force-dynamic'

// 画布上跑 AI 需要一个 ConceptVersion 承载生成物。此端点返回概念的最新版本，
// 若一个版本都没有则自动建 v1「画布工作版本」，让画布无需先手动建版本即可生成。
export async function POST(request: Request, { params }: { params: Promise<{ conceptId: string }> }) {
  const { conceptId } = await params
  try {
    const context = await getServerAuthContext(request)
    const concept = await prisma.productConcept.findFirst({
      where: { id: conceptId, tenantId: context.tenantId },
      select: { id: true },
    })
    if (!concept) throw new Error('概念不存在或无权访问')

    const latest = await prisma.conceptVersion.findFirst({
      where: { conceptId, tenantId: context.tenantId },
      orderBy: { version: 'desc' },
      select: { id: true, version: true },
    })
    if (latest) return ok({ conceptVersionId: latest.id, version: latest.version, created: false })

    const service = new ConceptService(new PrismaConceptRepository(prisma), new PrismaAuditSink(prisma))
    const created = await service.addVersion(context, conceptId, { summary: '画布工作版本' })
    return ok({ conceptVersionId: created.versionId, version: created.version, created: true }, { status: 201 })
  } catch (error) {
    return failFromError(error, 'WORKING_VERSION_FAILED', '获取工作版本失败', 400)
  }
}
