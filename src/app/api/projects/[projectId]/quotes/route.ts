import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { QuoteService, type CreateQuoteRequest } from '@/modules/supply-chain/application/quote-service'
import { PrismaQuoteRepository } from '@/modules/supply-chain/infrastructure/prisma-quote-repository'
import { failFromError, getServerAuthContext } from '../../../_shared/auth'
import { ok } from '../../../_shared/json'

export const dynamic = 'force-dynamic'

function parseQuote(value: unknown): CreateQuoteRequest {
  if (!value || typeof value !== 'object') throw new Error('请求体不能为空')
  const body = value as Record<string, unknown>
  if (typeof body.supplierId !== 'string' || !body.supplierId.trim()) throw new Error('supplierId 不能为空')
  const asString = (v: unknown) =>
    typeof v === 'string' ? v : typeof v === 'number' ? String(v) : undefined
  const totalCost = asString(body.totalCost)
  if (!totalCost) throw new Error('报价总额不能为空')
  return {
    supplierId: body.supplierId,
    currency: typeof body.currency === 'string' ? body.currency : undefined,
    totalCost,
    moq: asString(body.moq),
    sampleFee: asString(body.sampleFee),
    toolingFee: asString(body.toolingFee),
    leadDays: asString(body.leadDays),
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  try {
    const context = await getServerAuthContext(request)
    const service = new QuoteService(new PrismaQuoteRepository(prisma), new PrismaAuditSink(prisma))
    const comparison = await service.getComparison(context, projectId)
    return ok({
      projectId,
      targetCost: comparison.targetCost,
      rows: comparison.rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    })
  } catch (error) {
    return failFromError(error, 'QUOTES_READ_FAILED', '报价读取失败')
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  try {
    const context = await getServerAuthContext(request)
    const body = parseQuote(await request.json().catch(() => undefined))
    const service = new QuoteService(new PrismaQuoteRepository(prisma), new PrismaAuditSink(prisma))
    const result = await service.createQuote(context, projectId, body)
    return ok(result, { status: 201 })
  } catch (error) {
    return failFromError(error, 'QUOTE_CREATE_FAILED', '报价创建失败', 400)
  }
}
