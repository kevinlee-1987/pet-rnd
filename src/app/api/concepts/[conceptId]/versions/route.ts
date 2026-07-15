import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { ConceptService } from '@/modules/innovation/application/concept-service'
import { PrismaConceptRepository } from '@/modules/innovation/infrastructure/prisma-concept-repository'
import { failFromError, getServerAuthContext } from '../../../_shared/auth'
import { ok } from '../../../_shared/json'

export const dynamic = 'force-dynamic'

interface VersionBody {
  summary?: unknown
}

export async function POST(request: Request, { params }: { params: Promise<{ conceptId: string }> }) {
  const { conceptId } = await params
  try {
    const context = await getServerAuthContext(request)
    const body = (await request.json().catch(() => ({}))) as VersionBody
    if (typeof body.summary !== 'string' || !body.summary.trim()) throw new Error('版本说明不能为空')

    const service = new ConceptService(new PrismaConceptRepository(prisma), new PrismaAuditSink(prisma))
    const result = await service.addVersion(context, conceptId, { summary: body.summary.trim() })
    return ok(result, { status: 201 })
  } catch (error) {
    return failFromError(error, 'CONCEPT_VERSION_ADD_FAILED', '概念版本创建失败', 400)
  }
}
