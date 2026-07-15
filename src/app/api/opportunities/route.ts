import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { OpportunityService } from '@/modules/intelligence/application/opportunity-service'
import { PrismaOpportunityRepository } from '@/modules/intelligence/infrastructure/prisma-opportunity-repository'
import { failFromError, getServerAuthContext } from '../_shared/auth'
import { ok } from '../_shared/json'

export const dynamic = 'force-dynamic'

interface CreateBody {
  title?: unknown
  problem?: unknown
  audience?: unknown
  inspirationIds?: unknown
}

function parseBody(value: unknown): {
  title: string
  problem: string
  audience?: string
  inspirationIds: string[]
} {
  if (!value || typeof value !== 'object') throw new Error('请求体不能为空')
  const body = value as CreateBody
  if (typeof body.title !== 'string' || !body.title.trim()) throw new Error('机会标题不能为空')
  if (typeof body.problem !== 'string' || !body.problem.trim()) throw new Error('机会问题陈述不能为空')
  if (!Array.isArray(body.inspirationIds) || body.inspirationIds.length === 0) {
    throw new Error('至少需要引用一个灵感')
  }
  const inspirationIds = body.inspirationIds.filter(
    (id): id is string => typeof id === 'string' && id.trim().length > 0,
  )
  if (inspirationIds.length === 0) throw new Error('至少需要引用一个有效灵感')
  return {
    title: body.title.trim(),
    problem: body.problem.trim(),
    audience: typeof body.audience === 'string' && body.audience.trim() ? body.audience.trim() : undefined,
    inspirationIds,
  }
}

export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const items = await new PrismaOpportunityRepository(prisma).list(context.tenantId, 50)
    return ok({
      tenantId: context.tenantId,
      opportunities: items.map((item) => ({ ...item, createdAt: item.createdAt.toISOString() })),
    })
  } catch (error) {
    return failFromError(error, 'OPPORTUNITIES_READ_FAILED', '机会读取失败')
  }
}

export async function POST(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const body = parseBody(await request.json().catch(() => undefined))
    const service = new OpportunityService(
      new PrismaOpportunityRepository(prisma),
      new PrismaAuditSink(prisma),
    )
    const result = await service.createFromInspirations(context, body)
    return ok(result, { status: 201 })
  } catch (error) {
    return failFromError(error, 'OPPORTUNITY_CREATE_FAILED', '机会创建失败', 400)
  }
}
