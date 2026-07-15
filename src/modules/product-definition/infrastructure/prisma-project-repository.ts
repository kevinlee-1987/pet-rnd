import type { PrismaClient } from '@prisma/client'
import type { ProjectDetail, ProjectReadRepository, ProjectSummary } from '../domain/project'

export class PrismaProjectRepository implements ProjectReadRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(tenantId: string, limit: number): Promise<ProjectSummary[]> {
    const rows = await this.prisma.developmentProject.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: { id: true, code: true, name: true, status: true, conceptId: true, createdAt: true },
    })
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      status: row.status,
      conceptId: row.conceptId,
      createdAt: row.createdAt,
    }))
  }

  async getDetail(tenantId: string, projectId: string): Promise<ProjectDetail | null> {
    const row = await this.prisma.developmentProject.findFirst({
      where: { id: projectId, tenantId },
      select: {
        id: true,
        code: true,
        name: true,
        status: true,
        confidentiality: true,
        conceptId: true,
        approvedConceptVersionId: true,
        createdAt: true,
        concept: { select: { title: true } },
      },
    })
    if (!row) return null

    return {
      id: row.id,
      code: row.code,
      name: row.name,
      status: row.status,
      confidentiality: row.confidentiality,
      conceptId: row.conceptId,
      conceptTitle: row.concept?.title ?? null,
      approvedConceptVersionId: row.approvedConceptVersionId,
      createdAt: row.createdAt,
    }
  }
}
