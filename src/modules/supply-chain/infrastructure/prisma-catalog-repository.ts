import { Prisma, type PrismaClient } from '@prisma/client'
import type {
  CatalogItemInput,
  CatalogItemView,
  CatalogRepository,
  ProcessInput,
  ProcessView,
  SupplierInput,
  SupplierView,
} from '../domain/catalog'

function duplicateCode<T>(error: unknown): T {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw new Error('编号在当前租户内已存在，请更换 code')
  }
  throw error
}

const emptyJson = {} as Prisma.InputJsonValue

export class PrismaCatalogRepository implements CatalogRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createMaterial(tenantId: string, input: CatalogItemInput): Promise<{ id: string }> {
    try {
      const created = await this.prisma.material.create({
        data: {
          tenantId,
          code: input.code,
          name: input.name,
          category: input.category,
          spec: (input.spec as Prisma.InputJsonValue) ?? emptyJson,
          unitCost: input.unitCost ?? null,
          currency: input.currency ?? null,
        },
        select: { id: true },
      })
      return { id: created.id }
    } catch (error) {
      return duplicateCode(error)
    }
  }

  async listMaterials(tenantId: string, limit: number): Promise<CatalogItemView[]> {
    const rows = await this.prisma.material.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: { id: true, code: true, name: true, category: true, unitCost: true, currency: true, createdAt: true },
    })
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      category: row.category,
      unitCost: row.unitCost?.toString() ?? null,
      currency: row.currency,
      createdAt: row.createdAt,
    }))
  }

  async createComponent(tenantId: string, input: CatalogItemInput): Promise<{ id: string }> {
    try {
      const created = await this.prisma.component.create({
        data: {
          tenantId,
          code: input.code,
          name: input.name,
          category: input.category,
          spec: (input.spec as Prisma.InputJsonValue) ?? emptyJson,
          unitCost: input.unitCost ?? null,
          currency: input.currency ?? null,
        },
        select: { id: true },
      })
      return { id: created.id }
    } catch (error) {
      return duplicateCode(error)
    }
  }

  async listComponents(tenantId: string, limit: number): Promise<CatalogItemView[]> {
    const rows = await this.prisma.component.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: { id: true, code: true, name: true, category: true, unitCost: true, currency: true, createdAt: true },
    })
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      category: row.category,
      unitCost: row.unitCost?.toString() ?? null,
      currency: row.currency,
      createdAt: row.createdAt,
    }))
  }

  async createProcess(tenantId: string, input: ProcessInput): Promise<{ id: string }> {
    try {
      const created = await this.prisma.manufacturingProcess.create({
        data: {
          tenantId,
          code: input.code,
          name: input.name,
          category: input.category,
          constraints: (input.constraints as Prisma.InputJsonValue) ?? Prisma.JsonNull,
          risks: (input.risks as Prisma.InputJsonValue) ?? Prisma.JsonNull,
        },
        select: { id: true },
      })
      return { id: created.id }
    } catch (error) {
      return duplicateCode(error)
    }
  }

  async listProcesses(tenantId: string, limit: number): Promise<ProcessView[]> {
    const rows = await this.prisma.manufacturingProcess.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: { id: true, code: true, name: true, category: true, createdAt: true },
    })
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      category: row.category,
      createdAt: row.createdAt,
    }))
  }

  async createSupplier(tenantId: string, input: SupplierInput): Promise<{ id: string }> {
    try {
      const created = await this.prisma.supplier.create({
        data: {
          tenantId,
          code: input.code,
          name: input.name,
          capabilities: (input.capabilities as Prisma.InputJsonValue) ?? Prisma.JsonNull,
          rating: input.rating ?? null,
        },
        select: { id: true },
      })
      return { id: created.id }
    } catch (error) {
      return duplicateCode(error)
    }
  }

  async listSuppliers(tenantId: string, limit: number): Promise<SupplierView[]> {
    const rows = await this.prisma.supplier.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: { id: true, code: true, name: true, rating: true, createdAt: true },
    })
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      rating: row.rating?.toString() ?? null,
      createdAt: row.createdAt,
    }))
  }
}
