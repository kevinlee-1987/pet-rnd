import { Prisma, type PrismaClient } from '@prisma/client'
import type { ConceptConversionSource, ProjectConversionStore } from '../domain/project'

export class PrismaProjectConversionStore implements ProjectConversionStore {
  constructor(private readonly prisma: PrismaClient) {}

  async loadConcept(tenantId: string, conceptId: string): Promise<ConceptConversionSource | null> {
    const concept = await this.prisma.productConcept.findFirst({
      where: { id: conceptId, tenantId },
      select: {
        status: true,
        versions: { orderBy: { version: 'desc' }, take: 1, select: { id: true } },
      },
    })
    if (!concept) return null
    return { status: concept.status, latestVersionId: concept.versions[0]?.id ?? null }
  }

  async convert(
    tenantId: string,
    input: { conceptId: string; versionId: string; code: string; name: string },
  ): Promise<{ projectId: string }> {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        // 事务内二次校验概念仍为 APPROVED，避免并发下越过闸门。
        const concept = await transaction.productConcept.findFirst({
          where: { id: input.conceptId, tenantId },
          select: { status: true },
        })
        if (!concept) throw new Error('概念不存在或不属于当前租户')
        if (concept.status !== 'APPROVED') throw new Error('只有已批准的概念才能转为开发项目')

        const project = await transaction.developmentProject.create({
          data: {
            tenantId,
            conceptId: input.conceptId,
            approvedConceptVersionId: input.versionId,
            code: input.code,
            name: input.name,
            status: 'PLANNING',
          },
          select: { id: true },
        })

        await transaction.productConcept.update({
          where: { id: input.conceptId },
          data: { status: 'CONVERTED_TO_PROJECT' },
        })

        // 冻结被引用的概念版本，锁定项目所依据的设计版本。
        await transaction.conceptVersion.update({
          where: { id: input.versionId },
          data: { status: 'FROZEN' },
        })

        return { projectId: project.id }
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new Error('项目编号已存在，请更换 code')
      }
      throw error
    }
  }
}
