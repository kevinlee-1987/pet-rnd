import type { PrismaClient } from '@prisma/client'
import type {
  ProductAnalysisRepository,
  ProductAnalysisResult,
} from '../domain/product-analysis'
import { normalizeFacets } from '../domain/facet-normalize'

export class PrismaProductAnalysisRepository implements ProductAnalysisRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async loadForAnalysis(
    tenantId: string,
    sourceProductId: string,
  ): Promise<{ title: string; description?: string; imageUrls?: string[] } | null> {
    const product = await this.prisma.sourceProduct.findFirst({
      where: { id: sourceProductId, tenantId },
      select: {
        externalId: true,
        snapshots: {
          orderBy: { observedAt: 'desc' },
          take: 1,
          select: { title: true, description: true, payload: true },
        },
      },
    })
    if (!product) return null
    const snapshot = product.snapshots[0]
    const payload = snapshot?.payload
    const imageUrls =
      payload && typeof payload === 'object' && 'imageUrls' in payload && Array.isArray((payload as { imageUrls?: unknown }).imageUrls)
        ? ((payload as { imageUrls: unknown[] }).imageUrls.filter((x) => typeof x === 'string') as string[])
        : undefined
    return {
      title: snapshot?.title ?? product.externalId,
      description: snapshot?.description ?? undefined,
      imageUrls,
    }
  }

  async upsertAnalysis(
    tenantId: string,
    sourceProductId: string,
    result: ProductAnalysisResult,
  ): Promise<{ analysisId: string }> {
    // 归一发散维度(material/style/audience)到标准桶,保持左侧筛选整洁。
    const norm = normalizeFacets(result)
    const data = {
      status: 'READY' as const,
      category: result.category,
      style: norm.style,
      priceTier: result.priceTier,
      audience: norm.audience,
      material: norm.material,
      structure: result.structure,
      functionDesign: result.functionDesign,
      sellingPoint: result.sellingPoint,
      colorPalette: result.colorPalette,
      tags: result.tags,
      model: result.model,
    }
    const analysis = await this.prisma.productAnalysis.upsert({
      where: { sourceProductId },
      create: { tenantId, sourceProductId, ...data },
      update: data,
      select: { id: true },
    })
    return { analysisId: analysis.id }
  }
}
