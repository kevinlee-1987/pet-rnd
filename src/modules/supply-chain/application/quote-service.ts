import type { AuditSink } from '@/infrastructure/audit/audit-event'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import type { CreateQuoteInput, QuoteComparison, QuoteRepository } from '../domain/quote'

export interface CreateQuoteRequest {
  supplierId: string
  currency?: string
  totalCost: string
  moq?: string
  sampleFee?: string
  toolingFee?: string
  leadDays?: string
}

function positiveDecimal(value: string, label: string): string {
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) throw new Error(`${label}必须是正数`)
  return value.trim()
}

function nonNegativeDecimal(value: string | undefined, label: string): string | undefined {
  if (value === undefined || value.trim() === '') return undefined
  const num = Number(value)
  if (!Number.isFinite(num) || num < 0) throw new Error(`${label}必须是非负数字`)
  return value.trim()
}

function nonNegativeInt(value: string | undefined, label: string): number | undefined {
  if (value === undefined || value.trim() === '') return undefined
  const num = Number(value)
  if (!Number.isInteger(num) || num < 0) throw new Error(`${label}必须是非负整数`)
  return num
}

/**
 * 供应商报价应用服务。创建属 supplier.write；比较读取按成员访问。
 * 报价版本由仓储自增；金额/费用/MOQ/交期在此校验。
 */
export class QuoteService {
  constructor(
    private readonly quotes: QuoteRepository,
    private readonly auditSink: AuditSink,
  ) {}

  async createQuote(
    context: AuthContext,
    projectId: string,
    request: CreateQuoteRequest,
  ): Promise<{ quoteId: string; version: number }> {
    assertAuthorized(context, 'supplier.write')

    const pid = projectId.trim()
    const supplierId = request.supplierId.trim()
    if (!pid) throw new Error('项目 ID 不能为空')
    if (!supplierId) throw new Error('供应商 ID 不能为空')

    if (!(await this.quotes.projectExists(context.tenantId, pid))) {
      throw new Error('项目不存在或不属于当前租户')
    }
    if (!(await this.quotes.supplierExists(context.tenantId, supplierId))) {
      throw new Error('供应商不存在或不属于当前租户')
    }

    const input: CreateQuoteInput = {
      supplierId,
      currency: request.currency?.trim() || 'CNY',
      totalCost: positiveDecimal(request.totalCost, '报价总额'),
      moq: nonNegativeInt(request.moq, 'MOQ'),
      sampleFee: nonNegativeDecimal(request.sampleFee, '打样费'),
      toolingFee: nonNegativeDecimal(request.toolingFee, '模具费'),
      leadDays: nonNegativeInt(request.leadDays, '交期天数'),
    }

    const result = await this.quotes.createQuote(context.tenantId, pid, input)

    await this.auditSink.record(
      auditEventFromContext(context, {
        action: 'quote.create',
        entityType: 'SupplierQuote',
        entityId: result.quoteId,
        metadata: { projectId: pid, supplierId, version: result.version, totalCost: input.totalCost },
      }),
    )
    return result
  }

  async getComparison(context: AuthContext, projectId: string): Promise<QuoteComparison> {
    return this.quotes.compareByProject(context.tenantId, projectId.trim())
  }
}
