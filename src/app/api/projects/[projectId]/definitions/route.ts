import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { ProductDefinitionService } from '@/modules/product-definition/application/product-definition-service'
import { PrismaProductDefinitionRepository } from '@/modules/product-definition/infrastructure/prisma-product-definition-repository'
import { failFromError, getServerAuthContext } from '../../../_shared/auth'
import { ok } from '../../../_shared/json'

export const dynamic = 'force-dynamic'

interface CreateBody {
  brief?: unknown
  specification?: unknown
}

function parseBody(value: unknown): { brief: string; specification: string } {
  if (!value || typeof value !== 'object') throw new Error('请求体不能为空')
  const body = value as CreateBody
  if (typeof body.brief !== 'string' || !body.brief.trim()) throw new Error('开发 Brief 不能为空')
  if (typeof body.specification !== 'string' || !body.specification.trim()) throw new Error('规格不能为空')
  return { brief: body.brief.trim(), specification: body.specification.trim() }
}

export async function GET(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  try {
    const context = await getServerAuthContext(request)
    const definitions = await new PrismaProductDefinitionRepository(prisma).listByProject(
      context.tenantId,
      projectId,
    )
    return ok({
      projectId,
      definitions: definitions.map((definition) => ({
        ...definition,
        createdAt: definition.createdAt.toISOString(),
      })),
    })
  } catch (error) {
    return failFromError(error, 'DEFINITIONS_READ_FAILED', '产品定义读取失败')
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  try {
    const context = await getServerAuthContext(request)
    const body = parseBody(await request.json().catch(() => undefined))
    const service = new ProductDefinitionService(
      new PrismaProductDefinitionRepository(prisma),
      new PrismaAuditSink(prisma),
    )
    const result = await service.createVersion(context, { projectId, ...body })
    return ok(result, { status: 201 })
  } catch (error) {
    return failFromError(error, 'DEFINITION_CREATE_FAILED', '产品定义创建失败', 400)
  }
}
