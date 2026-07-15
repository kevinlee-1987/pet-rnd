import { Prisma, type PrismaClient } from '@prisma/client'
import type {
  AddBomLineInput,
  BomRepository,
  BomVersionDetail,
  BomVersionSummary,
} from '../domain/bom'
import { isBomVersionStatus, assertBomVersionTransition, type BomVersionStatus } from '../domain/bom-version-state'

type Tx = Prisma.TransactionClient

function status(value: string): BomVersionStatus {
  return isBomVersionStatus(value) ? value : 'DRAFT'
}

function lineCost(
  quantity: Prisma.Decimal | string,
  unitCost: Prisma.Decimal | string | null,
  wasteRate: Prisma.Decimal | string | null,
): Prisma.Decimal {
  const q = new Prisma.Decimal(quantity)
  const c = new Prisma.Decimal(unitCost ?? 0)
  const w = new Prisma.Decimal(wasteRate ?? 0)
  return q.mul(c).mul(new Prisma.Decimal(1).plus(w))
}

async function recomputeTotal(tx: Tx, bomId: string): Promise<Prisma.Decimal> {
  const lines = await tx.bomLine.findMany({
    where: { bomVersionId: bomId },
    select: { quantity: true, unitCost: true, wasteRate: true },
  })
  let total = new Prisma.Decimal(0)
  for (const line of lines) {
    total = total.plus(lineCost(line.quantity, line.unitCost, line.wasteRate))
  }
  await tx.bomVersion.update({ where: { id: bomId }, data: { totalCost: total } })
  return total
}

export class PrismaBomRepository implements BomRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async projectExists(tenantId: string, projectId: string): Promise<boolean> {
    const row = await this.prisma.developmentProject.findFirst({
      where: { id: projectId, tenantId },
      select: { id: true },
    })
    return row !== null
  }

  async createVersion(
    tenantId: string,
    projectId: string,
    currency: string,
  ): Promise<{ bomId: string; version: number }> {
    return this.prisma.$transaction(async (tx) => {
      const project = await tx.developmentProject.findFirst({
        where: { id: projectId, tenantId },
        select: { id: true },
      })
      if (!project) throw new Error('项目不存在或不属于当前租户')

      const max = await tx.bomVersion.aggregate({ where: { projectId }, _max: { version: true } })
      const version = (max._max.version ?? 0) + 1

      const created = await tx.bomVersion.create({
        data: { tenantId, projectId, version, status: 'DRAFT', currency, totalCost: new Prisma.Decimal(0) },
        select: { id: true },
      })
      return { bomId: created.id, version }
    })
  }

  async addLine(
    tenantId: string,
    bomId: string,
    input: AddBomLineInput,
  ): Promise<{ lineId: string; totalCost: string }> {
    return this.prisma.$transaction(async (tx) => {
      const bom = await tx.bomVersion.findFirst({
        where: { id: bomId, tenantId },
        select: { id: true, status: true },
      })
      if (!bom) throw new Error('BOM 版本不存在或不属于当前租户')
      if (status(bom.status) !== 'DRAFT') throw new Error('只能向草稿 BOM 添加行')

      let name = input.name ?? null
      let unitCost = input.unitCost ?? null

      // 引用库条目时带出名称与单价（仅当未显式提供）。
      if (input.itemId) {
        if (input.itemType === 'MATERIAL' || input.itemType === 'COMPONENT') {
          const item =
            input.itemType === 'MATERIAL'
              ? await tx.material.findFirst({ where: { id: input.itemId, tenantId }, select: { name: true, unitCost: true } })
              : await tx.component.findFirst({ where: { id: input.itemId, tenantId }, select: { name: true, unitCost: true } })
          if (!item) throw new Error('引用的库条目不存在或不属于当前租户')
          name = name ?? item.name
          unitCost = unitCost ?? (item.unitCost ? item.unitCost.toString() : null)
        } else if (input.itemType === 'PROCESS') {
          const proc = await tx.manufacturingProcess.findFirst({
            where: { id: input.itemId, tenantId },
            select: { name: true },
          })
          if (!proc) throw new Error('引用的工艺不存在或不属于当前租户')
          name = name ?? proc.name
        }
      }
      if (!name) throw new Error('BOM 行缺少名称')

      const position = await tx.bomLine.count({ where: { bomVersionId: bomId } })
      const line = await tx.bomLine.create({
        data: {
          tenantId,
          bomVersionId: bomId,
          itemType: input.itemType,
          itemId: input.itemId ?? null,
          name,
          quantity: new Prisma.Decimal(input.quantity),
          unit: input.unit,
          unitCost: unitCost !== null ? new Prisma.Decimal(unitCost) : null,
          wasteRate: input.wasteRate !== undefined ? new Prisma.Decimal(input.wasteRate) : null,
          position,
        },
        select: { id: true },
      })

      const total = await recomputeTotal(tx, bomId)
      return { lineId: line.id, totalCost: total.toString() }
    })
  }

  async freezeVersion(
    tenantId: string,
    bomId: string,
  ): Promise<{ version: number; totalCost: string; superseded: number }> {
    return this.prisma.$transaction(async (tx) => {
      const bom = await tx.bomVersion.findFirst({
        where: { id: bomId, tenantId },
        select: { id: true, projectId: true, version: true, status: true },
      })
      if (!bom) throw new Error('BOM 版本不存在或不属于当前租户')

      assertBomVersionTransition(status(bom.status), 'FROZEN')

      const total = await recomputeTotal(tx, bomId)

      const superseded = await tx.bomVersion.updateMany({
        where: { projectId: bom.projectId, tenantId, status: 'FROZEN', id: { not: bom.id } },
        data: { status: 'SUPERSEDED' },
      })

      await tx.bomVersion.update({ where: { id: bom.id }, data: { status: 'FROZEN' } })

      return { version: bom.version, totalCost: total.toString(), superseded: superseded.count }
    })
  }

  async listByProject(tenantId: string, projectId: string): Promise<BomVersionSummary[]> {
    const rows = await this.prisma.bomVersion.findMany({
      where: { tenantId, projectId },
      orderBy: { version: 'desc' },
      select: {
        id: true,
        version: true,
        status: true,
        totalCost: true,
        currency: true,
        createdAt: true,
        _count: { select: { lines: true } },
      },
    })
    return rows.map((row) => ({
      id: row.id,
      version: row.version,
      status: status(row.status),
      totalCost: row.totalCost?.toString() ?? null,
      currency: row.currency,
      lineCount: row._count.lines,
      createdAt: row.createdAt,
    }))
  }

  async getDetail(tenantId: string, bomId: string): Promise<BomVersionDetail | null> {
    const row = await this.prisma.bomVersion.findFirst({
      where: { id: bomId, tenantId },
      select: {
        id: true,
        version: true,
        status: true,
        totalCost: true,
        currency: true,
        createdAt: true,
        lines: {
          orderBy: { position: 'asc' },
          select: {
            id: true,
            itemType: true,
            itemId: true,
            name: true,
            quantity: true,
            unit: true,
            unitCost: true,
            wasteRate: true,
            position: true,
          },
        },
      },
    })
    if (!row) return null

    return {
      id: row.id,
      version: row.version,
      status: status(row.status),
      totalCost: row.totalCost?.toString() ?? null,
      currency: row.currency,
      createdAt: row.createdAt,
      lines: row.lines.map((line) => ({
        id: line.id,
        itemType: line.itemType,
        itemId: line.itemId,
        name: line.name,
        quantity: line.quantity.toString(),
        unit: line.unit,
        unitCost: line.unitCost?.toString() ?? null,
        wasteRate: line.wasteRate?.toString() ?? null,
        lineCost: lineCost(line.quantity, line.unitCost, line.wasteRate).toString(),
        position: line.position,
      })),
    }
  }
}
