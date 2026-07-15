import { Prisma, type PrismaClient } from '@prisma/client'
import type {
  CreateVisual3DInput,
  Visual3DMaterialPreset,
  Visual3DReadyInput,
  Visual3DRender,
  Visual3DRepository,
  Visual3DStatus,
  Visual3DSummary,
} from '../domain/visual-3d'

function asObject(item: Prisma.JsonValue): Record<string, unknown> | null {
  if (item && typeof item === 'object' && !Array.isArray(item)) {
    return item as Record<string, unknown>
  }
  return null
}

function coerceRenders(value: Prisma.JsonValue | null): Visual3DRender[] {
  if (!Array.isArray(value)) return []
  const out: Visual3DRender[] = []
  for (const raw of value) {
    const item = asObject(raw)
    if (!item) continue
    out.push({
      angle: String(item.angle ?? ''),
      storageKey: String(item.storageKey ?? ''),
      mimeType: String(item.mimeType ?? 'image/png'),
    })
  }
  return out
}

function coercePresets(value: Prisma.JsonValue | null): Visual3DMaterialPreset[] {
  if (!Array.isArray(value)) return []
  const out: Visual3DMaterialPreset[] = []
  for (const raw of value) {
    const item = asObject(raw)
    if (!item) continue
    out.push({
      name: String(item.name ?? ''),
      finish: String(item.finish ?? ''),
      color: String(item.color ?? ''),
    })
  }
  return out
}

export class PrismaVisual3DRepository implements Visual3DRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async conceptVersionExists(tenantId: string, conceptVersionId: string): Promise<boolean> {
    const row = await this.prisma.conceptVersion.findFirst({
      where: { id: conceptVersionId, tenantId },
      select: { id: true },
    })
    return row !== null
  }

  async create(tenantId: string, input: CreateVisual3DInput): Promise<{ id: string }> {
    const created = await this.prisma.visual3DConcept.create({
      data: {
        tenantId,
        conceptVersionId: input.conceptVersionId,
        status: 'QUEUED',
        assetClass: 'AI_3D_CONCEPT',
        prompt: input.prompt,
        promptVersion: input.promptVersion,
        params: (input.params as Prisma.InputJsonValue) ?? Prisma.JsonNull,
        actorId: input.actorId,
      },
      select: { id: true },
    })
    return { id: created.id }
  }

  async markGenerating(tenantId: string, id: string): Promise<void> {
    const result = await this.prisma.visual3DConcept.updateMany({
      where: { id, tenantId },
      data: { status: 'GENERATING' },
    })
    if (result.count === 0) throw new Error('3D 视觉概念不存在或不属于当前租户')
  }

  async markReady(tenantId: string, id: string, input: Visual3DReadyInput): Promise<void> {
    const result = await this.prisma.visual3DConcept.updateMany({
      where: { id, tenantId },
      data: {
        status: 'READY',
        provider: input.provider,
        model: input.model,
        modelVersion: input.modelVersion,
        cost: input.cost,
        currency: input.currency,
        renders: input.renders as unknown as Prisma.InputJsonValue,
        materialPresets: input.materialPresets as unknown as Prisma.InputJsonValue,
        error: null,
      },
    })
    if (result.count === 0) throw new Error('3D 视觉概念不存在或不属于当前租户')
  }

  async markFailed(tenantId: string, id: string, error: string): Promise<void> {
    await this.prisma.visual3DConcept.updateMany({
      where: { id, tenantId },
      data: { status: 'FAILED', error },
    })
  }

  async listByConceptVersion(tenantId: string, conceptVersionId: string): Promise<Visual3DSummary[]> {
    const rows = await this.prisma.visual3DConcept.findMany({
      where: { tenantId, conceptVersionId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        status: true,
        assetClass: true,
        prompt: true,
        selected: true,
        model: true,
        cost: true,
        currency: true,
        renders: true,
        materialPresets: true,
        error: true,
        createdAt: true,
      },
    })
    return rows.map((row) => ({
      id: row.id,
      status: row.status as Visual3DStatus,
      assetClass: row.assetClass,
      prompt: row.prompt,
      selected: row.selected,
      model: row.model,
      cost: row.cost?.toString() ?? null,
      currency: row.currency,
      renders: coerceRenders(row.renders),
      materialPresets: coercePresets(row.materialPresets),
      error: row.error,
      createdAt: row.createdAt,
    }))
  }

  async setSelected(tenantId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      const target = await transaction.visual3DConcept.findFirst({
        where: { id, tenantId },
        select: { id: true, conceptVersionId: true },
      })
      if (!target) throw new Error('3D 视觉概念不存在或不属于当前租户')

      // 同一 ConceptVersion 内互斥：先全部取消，再选中目标。
      await transaction.visual3DConcept.updateMany({
        where: { tenantId, conceptVersionId: target.conceptVersionId },
        data: { selected: false },
      })
      await transaction.visual3DConcept.update({
        where: { id: target.id },
        data: { selected: true },
      })
    })
  }
}
