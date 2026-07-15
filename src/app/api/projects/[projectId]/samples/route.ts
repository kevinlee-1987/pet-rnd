import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { SampleService } from '@/modules/sourcing-sampling/application/sample-service'
import { PrismaSampleRepository } from '@/modules/sourcing-sampling/infrastructure/prisma-sample-repository'
import { failFromError, getServerAuthContext } from '../../../_shared/auth'
import { ok } from '../../../_shared/json'

export const dynamic = 'force-dynamic'

interface CreateBody {
  supplierId?: unknown
  definitionVersionId?: unknown
  bomVersionId?: unknown
}

function parseBody(value: unknown): { supplierId: string; definitionVersionId: string; bomVersionId: string } {
  if (!value || typeof value !== 'object') throw new Error('请求体不能为空')
  const body = value as CreateBody
  if (typeof body.supplierId !== 'string' || !body.supplierId.trim()) throw new Error('supplierId 不能为空')
  if (typeof body.definitionVersionId !== 'string' || !body.definitionVersionId.trim()) {
    throw new Error('definitionVersionId 不能为空')
  }
  if (typeof body.bomVersionId !== 'string' || !body.bomVersionId.trim()) throw new Error('bomVersionId 不能为空')
  return {
    supplierId: body.supplierId.trim(),
    definitionVersionId: body.definitionVersionId.trim(),
    bomVersionId: body.bomVersionId.trim(),
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  try {
    const context = await getServerAuthContext(request)
    const samples = await new PrismaSampleRepository(prisma).listByProject(context.tenantId, projectId)
    return ok({
      projectId,
      samples: samples.map((sample) => ({ ...sample, createdAt: sample.createdAt.toISOString() })),
    })
  } catch (error) {
    return failFromError(error, 'SAMPLES_READ_FAILED', '样品读取失败')
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  try {
    const context = await getServerAuthContext(request)
    const body = parseBody(await request.json().catch(() => undefined))
    const service = new SampleService(new PrismaSampleRepository(prisma), new PrismaAuditSink(prisma))
    const result = await service.createSample(context, projectId, body)
    return ok(result, { status: 201 })
  } catch (error) {
    return failFromError(error, 'SAMPLE_CREATE_FAILED', '样品创建失败', 400)
  }
}
