import type { Prisma, PrismaClient } from '@prisma/client'
import type {
  CreateDefinitionInput,
  DefinitionContent,
  DefinitionVersionView,
  ProductDefinitionRepository,
} from '../domain/product-definition'
import {
  assertDefinitionVersionTransition,
  isDefinitionVersionStatus,
  type DefinitionVersionStatus,
} from '../domain/definition-version-state'

function coerceStatus(value: string): DefinitionVersionStatus {
  return isDefinitionVersionStatus(value) ? value : 'DRAFT'
}

function coerceContent(value: Prisma.JsonValue): DefinitionContent {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>
    return {
      brief: typeof record.brief === 'string' ? record.brief : '',
      specification: typeof record.specification === 'string' ? record.specification : '',
    }
  }
  return { brief: '', specification: '' }
}

export class PrismaProductDefinitionRepository implements ProductDefinitionRepository {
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
    input: CreateDefinitionInput,
  ): Promise<{ definitionId: string; version: number }> {
    return this.prisma.$transaction(async (transaction) => {
      const project = await transaction.developmentProject.findFirst({
        where: { id: input.projectId, tenantId },
        select: { id: true },
      })
      if (!project) throw new Error('项目不存在或不属于当前租户')

      const max = await transaction.productDefinitionVersion.aggregate({
        where: { projectId: input.projectId },
        _max: { version: true },
      })
      const nextVersion = (max._max.version ?? 0) + 1

      const created = await transaction.productDefinitionVersion.create({
        data: {
          tenantId,
          projectId: input.projectId,
          version: nextVersion,
          status: 'DRAFT',
          content: input.content as unknown as Prisma.InputJsonValue,
        },
        select: { id: true },
      })
      return { definitionId: created.id, version: nextVersion }
    })
  }

  async freezeVersion(
    tenantId: string,
    definitionId: string,
  ): Promise<{ definitionId: string; version: number; superseded: number }> {
    return this.prisma.$transaction(async (transaction) => {
      const definition = await transaction.productDefinitionVersion.findFirst({
        where: { id: definitionId, tenantId },
        select: { id: true, projectId: true, version: true, status: true },
      })
      if (!definition) throw new Error('产品定义版本不存在或不属于当前租户')

      assertDefinitionVersionTransition(coerceStatus(definition.status), 'FROZEN')

      // 把同项目其它已冻结版本置为 SUPERSEDED，保证至多一个当前冻结定义。
      const superseded = await transaction.productDefinitionVersion.updateMany({
        where: { projectId: definition.projectId, tenantId, status: 'FROZEN', id: { not: definition.id } },
        data: { status: 'SUPERSEDED' },
      })

      await transaction.productDefinitionVersion.update({
        where: { id: definition.id },
        data: { status: 'FROZEN' },
      })

      return { definitionId: definition.id, version: definition.version, superseded: superseded.count }
    })
  }

  async listByProject(tenantId: string, projectId: string): Promise<DefinitionVersionView[]> {
    const rows = await this.prisma.productDefinitionVersion.findMany({
      where: { tenantId, projectId },
      orderBy: { version: 'desc' },
      select: { id: true, version: true, status: true, content: true, createdAt: true },
    })
    return rows.map((row) => ({
      id: row.id,
      version: row.version,
      status: coerceStatus(row.status),
      content: coerceContent(row.content),
      createdAt: row.createdAt,
    }))
  }

  async getStatus(tenantId: string, definitionId: string): Promise<DefinitionVersionStatus | null> {
    const row = await this.prisma.productDefinitionVersion.findFirst({
      where: { id: definitionId, tenantId },
      select: { status: true },
    })
    return row ? coerceStatus(row.status) : null
  }
}
