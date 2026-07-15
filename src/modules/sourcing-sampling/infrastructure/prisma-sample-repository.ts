import type { Prisma, PrismaClient } from '@prisma/client'
import type {
  CreateSampleInput,
  SampleRepository,
  SampleReview,
  SampleView,
} from '../domain/sample'
import { isSampleStatus, type SampleStatus } from '../domain/sample-state'

function coerceStatus(value: string): SampleStatus {
  return isSampleStatus(value) ? value : 'REQUESTED'
}

function coerceReview(value: Prisma.JsonValue | null): SampleReview | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>
    const conclusion = typeof record.conclusion === 'string' ? record.conclusion : ''
    const issues = Array.isArray(record.issues) ? record.issues.map((i) => String(i)) : []
    if (!conclusion && issues.length === 0) return null
    return { conclusion, issues }
  }
  return null
}

export class PrismaSampleRepository implements SampleRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createSample(
    tenantId: string,
    projectId: string,
    input: CreateSampleInput,
  ): Promise<{ sampleId: string; version: number }> {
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

      const definition = await tx.productDefinitionVersion.findFirst({
        where: { id: input.definitionVersionId, tenantId, projectId },
        select: { status: true },
      })
      if (!definition) throw new Error('产品定义版本不存在或不属于该项目')
      if (definition.status !== 'FROZEN') throw new Error('打样必须引用已冻结的产品定义版本')

      const bom = await tx.bomVersion.findFirst({
        where: { id: input.bomVersionId, tenantId, projectId },
        select: { status: true },
      })
      if (!bom) throw new Error('BOM 版本不存在或不属于该项目')
      if (bom.status !== 'FROZEN') throw new Error('打样必须引用已冻结的 BOM 版本')

      const max = await tx.sample.aggregate({ where: { projectId }, _max: { version: true } })
      const version = (max._max.version ?? 0) + 1

      const created = await tx.sample.create({
        data: {
          tenantId,
          projectId,
          supplierId: input.supplierId,
          definitionVersionId: input.definitionVersionId,
          bomVersionId: input.bomVersionId,
          version,
          status: 'REQUESTED',
        },
        select: { id: true },
      })
      return { sampleId: created.id, version }
    })
  }

  async getStatus(tenantId: string, sampleId: string): Promise<SampleStatus | null> {
    const row = await this.prisma.sample.findFirst({
      where: { id: sampleId, tenantId },
      select: { status: true },
    })
    return row ? coerceStatus(row.status) : null
  }

  async updateStatus(tenantId: string, sampleId: string, toStatus: SampleStatus): Promise<void> {
    const result = await this.prisma.sample.updateMany({
      where: { id: sampleId, tenantId },
      data: { status: toStatus },
    })
    if (result.count === 0) throw new Error('样品不存在或不属于当前租户')
  }

  async setReview(tenantId: string, sampleId: string, review: SampleReview): Promise<void> {
    const result = await this.prisma.sample.updateMany({
      where: { id: sampleId, tenantId },
      data: { review: review as unknown as Prisma.InputJsonValue },
    })
    if (result.count === 0) throw new Error('样品不存在或不属于当前租户')
  }

  async listByProject(tenantId: string, projectId: string): Promise<SampleView[]> {
    const rows = await this.prisma.sample.findMany({
      where: { tenantId, projectId },
      orderBy: { version: 'desc' },
      select: {
        id: true,
        version: true,
        status: true,
        supplierId: true,
        review: true,
        createdAt: true,
        supplier: { select: { name: true } },
        definitionVersion: { select: { version: true } },
        bomVersion: { select: { version: true } },
      },
    })
    return rows.map((row) => ({
      id: row.id,
      version: row.version,
      status: coerceStatus(row.status),
      supplierId: row.supplierId,
      supplierName: row.supplier.name,
      definitionVersion: row.definitionVersion?.version ?? null,
      bomVersion: row.bomVersion?.version ?? null,
      review: coerceReview(row.review),
      createdAt: row.createdAt,
    }))
  }

  async approvedSampleId(tenantId: string, projectId: string): Promise<string | null> {
    const row = await this.prisma.sample.findFirst({
      where: { tenantId, projectId, status: 'APPROVED' },
      orderBy: { version: 'desc' },
      select: { id: true },
    })
    return row?.id ?? null
  }
}
