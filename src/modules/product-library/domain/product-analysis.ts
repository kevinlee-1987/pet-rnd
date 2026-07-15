/**
 * AI 视觉解析领域契约（新方向核心）。把来源产品图解析为 9 个可筛选维度：
 * 品类 · 风格 · 色彩搭配 · 材质 · 结构设计 · 功能设计 · 目标人群 · 价格档 · 卖点。
 * 输出仅为可编辑的分析建议，不是工程或法律结论。
 */

export interface ProductAnalysisResult {
  category: string
  style: string
  priceTier: string
  audience: string
  material: string
  structure: string
  functionDesign: string
  sellingPoint: string
  colorPalette: string[]
  tags: string[]
  model: string
}

export interface VisionAnalysisRequest {
  tenantId: string
  sourceProductId: string
  title: string
  description?: string
  imageUrls?: readonly string[]
}

/** 视觉解析 Provider。输出只是对产品图的属性识别建议。 */
export interface VisionProvider {
  readonly provider: string
  analyze(request: VisionAnalysisRequest): Promise<ProductAnalysisResult>
}

export interface ProductAnalysisRepository {
  /** 校验来源产品属于该租户，返回其标题（用于解析输入）。 */
  loadForAnalysis(
    tenantId: string,
    sourceProductId: string,
  ): Promise<{ title: string; description?: string; imageUrls?: string[] } | null>
  upsertAnalysis(
    tenantId: string,
    sourceProductId: string,
    result: ProductAnalysisResult,
  ): Promise<{ analysisId: string }>
}
