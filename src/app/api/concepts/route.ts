import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { ConceptService } from '@/modules/innovation/application/concept-service'
import { PrismaConceptRepository } from '@/modules/innovation/infrastructure/prisma-concept-repository'
import { failFromError, getServerAuthContext } from '../_shared/auth'
import { ok } from '../_shared/json'

export const dynamic = 'force-dynamic'

interface CreateBody {
  opportunityId?: unknown
  title?: unknown
  summary?: unknown
}

function parseBody(value: unknown): { opportunityId: string; title: string; summary: string } {
  if (!value || typeof value !== 'object') throw new Error('请求体不能为空')
  const body = value as CreateBody
  if (typeof body.opportunityId !== 'string' || !body.opportunityId.trim()) {
    throw new Error('opportunityId 不能为空')
  }
  if (typeof body.title !== 'string' || !body.title.trim()) throw new Error('概念标题不能为空')
  if (typeof body.summary !== 'string' || !body.summary.trim()) throw new Error('概念说明不能为空')
  return {
    opportunityId: body.opportunityId.trim(),
    title: body.title.trim(),
    summary: body.summary.trim(),
  }
}

export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const concepts = await new PrismaConceptRepository(prisma).list(context.tenantId, 50)
    return ok({
      tenantId: context.tenantId,
      concepts: concepts.map((concept) => ({ ...concept, createdAt: concept.createdAt.toISOString() })),
    })
  } catch (error) {
    return failFromError(error, 'CONCEPTS_READ_FAILED', '概念读取失败')
  }
}

export async function POST(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const body = parseBody(await request.json().catch(() => undefined))
    const service = new ConceptService(new PrismaConceptRepository(prisma), new PrismaAuditSink(prisma))
    const result = await service.createFromOpportunity(context, body)
    return ok(result, { status: 201 })
  } catch (error) {
    return failFromError(error, 'CONCEPT_CREATE_FAILED', '概念创建失败', 400)
  }
}
