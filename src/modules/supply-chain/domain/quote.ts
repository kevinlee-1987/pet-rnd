/**
 * 供应商报价领域契约。报价按 (供应商, 项目, 版本) 唯一，版本自增。
 * 比较：取每个供应商的最新版本，并与项目冻结 BOM 的目标成本对比差异。
 * 金额用字符串承载（底层 Decimal）。
 */

export interface CreateQuoteInput {
  supplierId: string
  currency: string
  totalCost: string
  moq?: number
  sampleFee?: string
  toolingFee?: string
  leadDays?: number
}

export interface QuoteComparisonRow {
  supplierId: string
  supplierName: string
  version: number
  currency: string
  totalCost: string
  /** 与目标成本（冻结 BOM 总成本）的差额，正数=高于目标；无冻结 BOM 时为 null。 */
  delta: string | null
  moq: number | null
  sampleFee: string | null
  toolingFee: string | null
  leadDays: number | null
  createdAt: Date
}

export interface QuoteComparison {
  /** 目标成本 = 项目当前冻结 BOM 的总成本；无冻结 BOM 时为 null。 */
  targetCost: string | null
  rows: QuoteComparisonRow[]
}

export interface QuoteRepository {
  projectExists(tenantId: string, projectId: string): Promise<boolean>
  supplierExists(tenantId: string, supplierId: string): Promise<boolean>
  createQuote(
    tenantId: string,
    projectId: string,
    input: CreateQuoteInput,
  ): Promise<{ quoteId: string; version: number }>
  /** 每个供应商取最新版本，按总成本升序返回，并附目标成本。 */
  compareByProject(tenantId: string, projectId: string): Promise<QuoteComparison>
}
