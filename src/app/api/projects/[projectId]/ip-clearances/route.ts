import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { IPService, type ClearanceRequest } from '@/modules/intellectual-property/application/ip-service'
import { PrismaIPRepository } from '@/modules/intellectual-property/infrastructure/prisma-ip-repository'
import { failFromError, getServerAuthContext } from '../../../_shared/auth'
import { ok } from '../../../_shared/json'

export const dynamic = 'force-dynamic'

function parseBody(value: unknown): ClearanceRequest {
  if (!value || typeof value !== 'object') throw new Error('请求体不能为空')
  const body = value as Record<string, unknown>
  if (typeof body.conclusion !== 'string' || !body.conclusion.trim()) throw new Error('放行结论不能为空')
  const jurisdictions = Array.isArray(body.jurisdictions)
    ? body.jurisdictions.filter((j): j is string => typeof j === 'string')
    : []
  return {
    conclusion: body.conclusion,
    jurisdictions,
    scope: body.scope && typeof body.scope === 'object' ? (body.scope as Record<string, unknown>) : undefined,
    expiresAt: typeof body.expiresAt === 'string' ? body.expiresAt : undefined,
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  try {
    const context = await getServerAuthContext(request)
    const clearances = await new PrismaIPRepository(prisma).listClearances(context.tenantId, projectId)
    return ok({
      projectId,
      clearances: clearances.map((c) => ({
        ...c,
        reviewedAt: c.reviewedAt.toISOString(),
        expiresAt: c.expiresAt?.toISOString() ?? null,
      })),
    })
  } catch (error) {
    return failFromError(error, 'IP_CLEARANCES_READ_FAILED', 'IP 放行读取失败')
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  try {
    const context = await getServerAuthContext(request)
    const body = parseBody(await request.json().catch(() => undefined))
    const service = new IPService(new PrismaIPRepository(prisma), new PrismaAuditSink(prisma))
    const result = await service.recordClearance(context, projectId, body)
    return ok(result, { status: 201 })
  } catch (error) {
    return failFromError(error, 'IP_CLEARANCE_CREATE_FAILED', 'IP 放行记录失败', 400)
  }
}
