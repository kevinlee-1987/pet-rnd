import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { IPService, type AssessRiskRequest } from '@/modules/intellectual-property/application/ip-service'
import { PrismaIPRepository } from '@/modules/intellectual-property/infrastructure/prisma-ip-repository'
import { failFromError, getServerAuthContext } from '../../../_shared/auth'
import { ok } from '../../../_shared/json'

export const dynamic = 'force-dynamic'

function parseBody(value: unknown): AssessRiskRequest {
  if (!value || typeof value !== 'object') throw new Error('请求体不能为空')
  const body = value as Record<string, unknown>
  if (typeof body.category !== 'string' || !body.category.trim()) throw new Error('风险类别不能为空')
  if (typeof body.description !== 'string' || !body.description.trim()) throw new Error('风险描述不能为空')
  if (typeof body.severity !== 'number') throw new Error('严重度必须是数字')
  if (typeof body.likelihood !== 'number') throw new Error('可能性必须是数字')
  const jurisdictions = Array.isArray(body.jurisdictions)
    ? body.jurisdictions.filter((j): j is string => typeof j === 'string')
    : []
  return {
    category: body.category,
    description: body.description,
    severity: body.severity,
    likelihood: body.likelihood,
    jurisdictions,
    sampleId: typeof body.sampleId === 'string' ? body.sampleId : undefined,
    ownerId: typeof body.ownerId === 'string' ? body.ownerId : undefined,
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  try {
    const context = await getServerAuthContext(request)
    const risks = await new PrismaIPRepository(prisma).listRisks(context.tenantId, projectId)
    return ok({
      projectId,
      risks: risks.map((risk) => ({ ...risk, createdAt: risk.createdAt.toISOString() })),
    })
  } catch (error) {
    return failFromError(error, 'IP_RISKS_READ_FAILED', 'IP 风险读取失败')
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  try {
    const context = await getServerAuthContext(request)
    const body = parseBody(await request.json().catch(() => undefined))
    const service = new IPService(new PrismaIPRepository(prisma), new PrismaAuditSink(prisma))
    const result = await service.assessRisk(context, projectId, body)
    return ok(result, { status: 201 })
  } catch (error) {
    return failFromError(error, 'IP_RISK_CREATE_FAILED', 'IP 风险评估失败', 400)
  }
}
