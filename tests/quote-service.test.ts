import { describe, expect, it } from 'vitest'
import type { AuditEvent, AuditSink } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { ForbiddenError } from '@/modules/identity/domain/auth-errors'
import { QuoteService } from '@/modules/supply-chain/application/quote-service'
import type { CreateQuoteInput, QuoteComparison, QuoteRepository } from '@/modules/supply-chain/domain/quote'

const sourcing: AuthContext = { tenantId: 'tenant_1', userId: 'user_s', role: 'SOURCING' }
const designer: AuthContext = { tenantId: 'tenant_1', userId: 'user_d', role: 'DESIGNER' }

class MemoryAuditSink implements AuditSink {
  readonly events: AuditEvent[] = []
  async record(event: AuditEvent): Promise<void> {
    this.events.push(event)
  }
}

class FakeQuoteRepository implements QuoteRepository {
  projectOk = true
  supplierOk = true
  created: Array<{ projectId: string; input: CreateQuoteInput }> = []

  async projectExists(): Promise<boolean> {
    return this.projectOk
  }
  async supplierExists(): Promise<boolean> {
    return this.supplierOk
  }
  async createQuote(_t: string, projectId: string, input: CreateQuoteInput) {
    this.created.push({ projectId, input })
    return { quoteId: 'q_1', version: 1 }
  }
  async compareByProject(): Promise<QuoteComparison> {
    return { targetCost: '26.5', rows: [] }
  }
}

describe('quote service — create', () => {
  it('requires supplier.write capability', async () => {
    const repo = new FakeQuoteRepository()
    const service = new QuoteService(repo, new MemoryAuditSink())
    await expect(
      service.createQuote(designer, 'p1', { supplierId: 's1', totalCost: '100' }),
    ).rejects.toBeInstanceOf(ForbiddenError)
    expect(repo.created).toHaveLength(0)
  })

  it('creates a quote (SOURCING), normalizes numbers, and audits', async () => {
    const repo = new FakeQuoteRepository()
    const audit = new MemoryAuditSink()
    const service = new QuoteService(repo, audit)

    const result = await service.createQuote(sourcing, 'p1', {
      supplierId: 's1',
      totalCost: '120.50',
      moq: '500',
      sampleFee: '80',
      toolingFee: '3000',
      leadDays: '35',
    })

    expect(result).toEqual({ quoteId: 'q_1', version: 1 })
    expect(repo.created[0]?.input).toMatchObject({
      supplierId: 's1',
      currency: 'CNY',
      totalCost: '120.50',
      moq: 500,
      sampleFee: '80',
      toolingFee: '3000',
      leadDays: 35,
    })
    expect(audit.events[0]?.action).toBe('quote.create')
  })

  it('rejects when the supplier is not in the tenant', async () => {
    const repo = new FakeQuoteRepository()
    repo.supplierOk = false
    const service = new QuoteService(repo, new MemoryAuditSink())
    await expect(
      service.createQuote(sourcing, 'p1', { supplierId: 'ghost', totalCost: '100' }),
    ).rejects.toThrow('供应商不存在或不属于当前租户')
  })

  it('rejects a non-positive total or fractional MOQ', async () => {
    const repo = new FakeQuoteRepository()
    const service = new QuoteService(repo, new MemoryAuditSink())
    await expect(
      service.createQuote(sourcing, 'p1', { supplierId: 's1', totalCost: '0' }),
    ).rejects.toThrow('报价总额必须是正数')
    await expect(
      service.createQuote(sourcing, 'p1', { supplierId: 's1', totalCost: '100', moq: '3.5' }),
    ).rejects.toThrow('MOQ必须是非负整数')
  })
})

describe('quote service — comparison', () => {
  it('returns the repository comparison for members', async () => {
    const repo = new FakeQuoteRepository()
    const service = new QuoteService(repo, new MemoryAuditSink())
    const comparison = await service.getComparison(sourcing, 'p1')
    expect(comparison.targetCost).toBe('26.5')
  })
})
