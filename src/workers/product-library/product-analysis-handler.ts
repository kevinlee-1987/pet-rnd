import type { AuditSink } from '@/infrastructure/audit/audit-event'
import type {
  ProductAnalysisRepository,
  VisionProvider,
} from '@/modules/product-library/domain/product-analysis'
import type { JobHandler, WorkerJob } from '../job-handler'

export interface ProductAnalysisHandlerDependencies {
  analysis: ProductAnalysisRepository
  /** 按租户解析 Provider(配置中心活动模型 > env > mock),每任务解析,配置改动即时生效。 */
  resolveProvider: (tenantId: string) => Promise<VisionProvider>
  auditSink?: AuditSink
}

export class ProductAnalysisHandler implements JobHandler {
  constructor(private readonly dependencies: ProductAnalysisHandlerDependencies) {}

  async handle(job: WorkerJob): Promise<{ sourceProductId: string; analysisId: string }> {
    const sourceProductId = job.data.payload.sourceProductId
    if (typeof sourceProductId !== 'string' || !sourceProductId.trim()) {
      throw new Error('任务字段 sourceProductId 不能为空')
    }
    const tenantId = job.data.tenantId

    const product = await this.dependencies.analysis.loadForAnalysis(tenantId, sourceProductId)
    if (!product) throw new Error('来源产品不存在或不属于当前租户')

    const provider = await this.dependencies.resolveProvider(tenantId)
    const result = await provider.analyze({
      tenantId,
      sourceProductId,
      title: product.title,
      description: product.description,
      imageUrls: product.imageUrls,
    })

    const saved = await this.dependencies.analysis.upsertAnalysis(tenantId, sourceProductId, result)

    await this.dependencies.auditSink?.record({
      tenantId,
      action: 'product.analysis.ready',
      entityType: 'ProductAnalysis',
      entityId: saved.analysisId,
      metadata: { sourceProductId, category: result.category, style: result.style, model: result.model },
      occurredAt: new Date(),
    })

    return { sourceProductId, analysisId: saved.analysisId }
  }
}
