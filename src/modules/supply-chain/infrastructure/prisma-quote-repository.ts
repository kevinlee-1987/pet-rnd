import { Prisma, type PrismaClient } from '@prisma/client'
import type {
  CreateQuoteInput,
  QuoteComparison,
  QuoteComparisonRow,
  QuoteRepository,
} from '../domain/quote'

export class PrismaQuoteRepository implements QuoteRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async projectExists(tenantId: string, projectId: string): Promise<boolean> {
    const row = await this.prisma.developmentProject.findFirst({
      where: { id: projectId, tenantId },
      select: { id: true },
    })
    return row !== null
  }

  async supplierExists(tenantId: string, supplierId: string): Promise<boolean> {
    const row = await this.prisma.supplier.findFirst({
      where: { id: supplierId, tenantId },
      select: { id: true },
    })
    return row !== null
  }

  async createQuote(
    tenantId: string,
    projectId: string,
    input: CreateQuoteInput,
  ): Promise<{ quoteId: string; version: number }> {
    return this.prisma.$transaction(async (tx) => {
      const project = await tx.developmentProject.findFirst({
        where: { id: projectId, tenantId },
        select: { id: true },
      })
      if (!project) throw new Error('项目不存在或不属于当前租户')

      const supplier = await tx.supplier.findFirst({
        where: { id: input.supplierId, tenantId },
        select: { id: true },
      })
      if (!supplier) throw new Error('供应商不存在或不属于当前租户')

      const max = await tx.supplierQuote.aggregate({
        where: { supplierId: input.supplierId, projectId },
        _max: { version: true },
      })
      const version = (max._max.version ?? 0) + 1

      const created = await tx.supplierQuote.create({
        data: {
          tenantId,
          supplierId: input.supplierId,
          projectId,
          version,
          currency: input.currency,
          totalCost: new Prisma.Decimal(input.totalCost),
          moq: input.moq ?? null,
          sampleFee: input.sampleFee !== undefined ? new Prisma.Decimal(input.sampleFee) : null,
          toolingFee: input.toolingFee !== undefined ? new Prisma.Decimal(input.toolingFee) : null,
          leadDays: input.leadDays ?? null,
          payload: {} as Prisma.InputJsonValue,
        },
        select: { id: true },
      })
      return { quoteId: created.id, version }
    })
  }

  async compareByProject(tenantId: string, projectId: string): Promise<QuoteComparison> {
    const frozenBom = await this.prisma.bomVersion.findFirst({
      where: { tenantId, projectId, status: 'FROZEN' },
      select: { totalCost: true },
    })
    const target = frozenBom?.totalCost ?? null

    const quotes = await this.prisma.supplierQuote.findMany({
      where: { tenantId, projectId },
      orderBy: { version: 'desc' },
      select: {
        id: true,
        supplierId: true,
        version: true,
        currency: true,
        totalCost: true,
        moq: true,
        sampleFee: true,
        toolingFee: true,
        leadDays: true,
        createdAt: true,
        supplier: { select: { name: true } },
      },
    })

    // 每个供应商保留最新版本（quotes 已按 version 降序）。
    const latestBySupplier = new Map<string, (typeof quotes)[number]>()
    for (const quote of quotes) {
      if (!latestBySupplier.has(quote.supplierId)) latestBySupplier.set(quote.supplierId, quote)
    }

    const rows: QuoteComparisonRow[] = [...latestBySupplier.values()].map((quote) => ({
      supplierId: quote.supplierId,
      supplierName: quote.supplier.name,
      version: quote.version,
      currency: quote.currency,
      totalCost: quote.totalCost.toString(),
      delta: target !== null ? quote.totalCost.minus(target).toString() : null,
      moq: quote.moq,
      sampleFee: quote.sampleFee?.toString() ?? null,
      toolingFee: quote.toolingFee?.toString() ?? null,
      leadDays: quote.leadDays,
      createdAt: quote.createdAt,
    }))

    // 按总成本升序（最便宜在前）。
    rows.sort((a, b) => new Prisma.Decimal(a.totalCost).comparedTo(new Prisma.Decimal(b.totalCost)))

    return { targetCost: target !== null ? target.toString() : null, rows }
  }
}
