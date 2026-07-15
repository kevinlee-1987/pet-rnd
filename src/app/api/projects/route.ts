import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { CreateProjectFromConceptService } from '@/modules/product-definition/application/create-project-from-concept'
import { PrismaProjectConversionStore } from '@/modules/product-definition/infrastructure/prisma-project-conversion-store'
import { PrismaProjectRepository } from '@/modules/product-definition/infrastructure/prisma-project-repository'
import { failFromError, getServerAuthContext } from '../_shared/auth'
import { ok } from '../_shared/json'

export const dynamic = 'force-dynamic'

interface CreateBody {
  conceptId?: unknown
  code?: unknown
  name?: unknown
}

function parseBody(value: unknown): { conceptId: string; code: string; name: string } {
  if (!value || typeof value !== 'object') throw new Error('请求体不能为空')
  const body = value as CreateBody
  if (typeof body.conceptId !== 'string' || !body.conceptId.trim()) throw new Error('conceptId 不能为空')
  if (typeof body.code !== 'string' || !body.code.trim()) throw new Error('项目编号不能为空')
  if (typeof body.name !== 'string' || !body.name.trim()) throw new Error('项目名称不能为空')
  return { conceptId: body.conceptId.trim(), code: body.code.trim(), name: body.name.trim() }
}

export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const projects = await new PrismaProjectRepository(prisma).list(context.tenantId, 50)
    return ok({
      tenantId: context.tenantId,
      projects: projects.map((project) => ({ ...project, createdAt: project.createdAt.toISOString() })),
    })
  } catch (error) {
    return failFromError(error, 'PROJECTS_READ_FAILED', '项目读取失败')
  }
}

export async function POST(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const body = parseBody(await request.json().catch(() => undefined))
    const service = new CreateProjectFromConceptService(
      new PrismaProjectConversionStore(prisma),
      new PrismaAuditSink(prisma),
    )
    const result = await service.execute(context, body)
    return ok(result, { status: 201 })
  } catch (error) {
    return failFromError(error, 'PROJECT_CREATE_FAILED', '项目创建失败', 400)
  }
}
