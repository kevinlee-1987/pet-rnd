import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { IPService } from '@/modules/intellectual-property/application/ip-service'
import { isRiskStatus } from '@/modules/intellectual-property/domain/ip-risk'
import { PrismaIPRepository } from '@/modules/intellectual-property/infrastructure/prisma-ip-repository'
import { failFromError, getServerAuthContext } from '../../_shared/auth'
import { ok } from '../../_shared/json'

export const dynamic = 'force-dynamic'

export async function PATCH(request: Request, { params }: { params: Promise<{ riskId: string }> }) {
  const { riskId } = await params
  try {
    const context = await getServerAuthContext(request)
    const body = (await request.json().catch(() => ({}))) as { status?: unknown }
    if (typeof body.status !== 'string' || !isRiskStatus(body.status)) throw new Error('非法的风险状态')
    const service = new IPService(new PrismaIPRepository(prisma), new PrismaAuditSink(prisma))
    await service.changeRiskStatus(context, riskId, body.status)
    return ok({ riskId })
  } catch (error) {
    return failFromError(error, 'IP_RISK_UPDATE_FAILED', 'IP 风险更新失败', 400)
  }
}
