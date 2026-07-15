import type { AuditSink } from '@/infrastructure/audit/audit-event'
import type { SourceAdapterRegistry } from '@/modules/intelligence/domain/source-adapter-registry'
import { sourceAdapterTypeFromPolicy } from '@/modules/intelligence/domain/source-adapter-registry'
import type { BrandSourceRepository } from '@/modules/intelligence/domain/brand-source'
import type { SourceProductRepository } from '@/modules/intelligence/domain/source-product-repository'
import type { JobHandler, WorkerJob } from '../job-handler'

export interface SourceDiscoverPayload extends Readonly<Record<string, unknown>> {
  brandId: string
  cursor?: string
}

export interface SourceFetchProductPayload extends Readonly<Record<string, unknown>> {
  brandId: string
  url: string
}

/** 快照落库后自动触发 AI 视觉解析(把发现/导入的产品带进产品库并解析)。 */
export interface SnapshotAnalysisEnqueuer {
  enqueueAnalysis(tenantId: string, sourceProductId: string, contentHash: string): Promise<void>
}

export interface SourceHandlerDependencies {
  brands: BrandSourceRepository
  sourceProducts: SourceProductRepository
  adapters: SourceAdapterRegistry
  auditSink?: AuditSink
  analysisEnqueuer?: SnapshotAnalysisEnqueuer
}

async function enqueueAnalysisSafely(
  enqueuer: SnapshotAnalysisEnqueuer | undefined,
  tenantId: string,
  sourceProductId: string,
  contentHash: string,
): Promise<void> {
  if (!enqueuer) return
  // 尽力而为:解析入队失败不应让发现任务失败。
  try {
    await enqueuer.enqueueAnalysis(tenantId, sourceProductId, contentHash)
  } catch {
    /* ignore */
  }
}

function assertString(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`任务字段 ${field} 不能为空`)
  return value
}

function assertOptionalString(value: unknown, field: string): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || !value.trim()) throw new Error(`任务字段 ${field} 必须是非空字符串`)
  return value
}

export function parseSourceDiscoverPayload(payload: Readonly<Record<string, unknown>>): SourceDiscoverPayload {
  return {
    brandId: assertString(payload.brandId, 'brandId'),
    cursor: assertOptionalString(payload.cursor, 'cursor'),
  }
}

export function parseSourceFetchProductPayload(payload: Readonly<Record<string, unknown>>): SourceFetchProductPayload {
  return {
    brandId: assertString(payload.brandId, 'brandId'),
    url: assertString(payload.url, 'url'),
  }
}

export class SourceDiscoverHandler implements JobHandler {
  constructor(private readonly dependencies?: SourceHandlerDependencies) {}

  async handle(job: WorkerJob): Promise<{
    brandId: string
    cursor?: string
    accepted?: true
    recordedSnapshots?: number
    nextCursor?: string
  }> {
    const payload = parseSourceDiscoverPayload(job.data.payload)
    if (!this.dependencies) {
      return payload.cursor
        ? { brandId: payload.brandId, cursor: payload.cursor, accepted: true }
        : { brandId: payload.brandId, accepted: true }
    }

    const brand = await this.dependencies.brands.findById(job.data.tenantId, payload.brandId)
    if (!brand) throw new Error('品牌来源不存在或不属于当前租户')
    if (!brand.enabled) throw new Error('品牌来源已停用')

    const adapter = this.dependencies.adapters.get(sourceAdapterTypeFromPolicy(brand.policy, 'http-sitemap'))
    const discovery = await adapter.discoverProducts(brand.policy, payload.cursor)

    const snapshots = []
    for (const product of discovery.products) {
      const recorded = await this.dependencies.sourceProducts.recordSnapshot(job.data.tenantId, brand.id, product)
      snapshots.push(recorded)
      await enqueueAnalysisSafely(this.dependencies.analysisEnqueuer, job.data.tenantId, recorded.sourceProductId, recorded.contentHash)
    }

    await this.dependencies.auditSink?.record({
      tenantId: job.data.tenantId,
      action: 'source.discovery.record',
      entityType: 'Brand',
      entityId: brand.id,
      metadata: {
        cursor: payload.cursor,
        recordedSnapshots: snapshots.length,
        nextCursor: discovery.nextCursor,
      },
      occurredAt: new Date(),
    })

    return {
      brandId: brand.id,
      cursor: payload.cursor,
      recordedSnapshots: snapshots.length,
      nextCursor: discovery.nextCursor,
    }
  }
}

export class SourceFetchProductHandler implements JobHandler {
  constructor(private readonly dependencies: SourceHandlerDependencies) {}

  async handle(job: WorkerJob): Promise<{
    brandId: string
    url: string
    sourceProductId: string
    snapshotId: string
    contentHash: string
  }> {
    const payload = parseSourceFetchProductPayload(job.data.payload)
    const brand = await this.dependencies.brands.findById(job.data.tenantId, payload.brandId)
    if (!brand) throw new Error('品牌来源不存在或不属于当前租户')
    if (!brand.enabled) throw new Error('品牌来源已停用')

    const adapter = this.dependencies.adapters.get(sourceAdapterTypeFromPolicy(brand.policy))
    const product = await adapter.fetchProduct(brand.policy, payload.url)
    const snapshot = await this.dependencies.sourceProducts.recordSnapshot(job.data.tenantId, brand.id, product)
    await enqueueAnalysisSafely(this.dependencies.analysisEnqueuer, job.data.tenantId, snapshot.sourceProductId, snapshot.contentHash)

    await this.dependencies.auditSink?.record({
      tenantId: job.data.tenantId,
      action: 'source.product.fetch.record',
      entityType: 'SourceProduct',
      entityId: snapshot.sourceProductId,
      metadata: {
        brandId: brand.id,
        url: payload.url,
        snapshotId: snapshot.snapshotId,
        contentHash: snapshot.contentHash,
      },
      occurredAt: new Date(),
    })

    return {
      brandId: brand.id,
      url: payload.url,
      sourceProductId: snapshot.sourceProductId,
      snapshotId: snapshot.snapshotId,
      contentHash: snapshot.contentHash,
    }
  }
}

export function createSourceHandlers(dependencies: SourceHandlerDependencies): {
  discover: SourceDiscoverHandler
  fetchProduct: SourceFetchProductHandler
} {
  return {
    discover: new SourceDiscoverHandler(dependencies),
    fetchProduct: new SourceFetchProductHandler(dependencies),
  }
}
