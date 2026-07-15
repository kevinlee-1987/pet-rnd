import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { PrismaJobRecordRepository } from '@/infrastructure/jobs/prisma-job-record-repository'
import { prisma } from '@/infrastructure/prisma/client'
import { createJobQueue } from '@/infrastructure/queue/create-job-queue'
import { EnqueueConceptImageUseCase } from '@/modules/knowledge-ai/application/enqueue-concept-image'
import { PrismaConceptImageRepository } from '@/modules/knowledge-ai/infrastructure/prisma-concept-image-repository'
import { failFromError, getServerAuthContext } from '../_shared/auth'
import { ok } from '../_shared/json'

export const dynamic = 'force-dynamic'

interface EnqueueBody {
  conceptVersionId?: unknown
  prompt?: unknown
  promptVersion?: unknown
}

function parseBody(value: unknown): { conceptVersionId: string; prompt: string; promptVersion?: string } {
  if (!value || typeof value !== 'object') throw new Error('请求体不能为空')
  const body = value as EnqueueBody
  if (typeof body.conceptVersionId !== 'string' || !body.conceptVersionId.trim()) {
    throw new Error('conceptVersionId 不能为空')
  }
  if (typeof body.prompt !== 'string' || !body.prompt.trim()) throw new Error('提示词不能为空')
  return {
    conceptVersionId: body.conceptVersionId.trim(),
    prompt: body.prompt.trim(),
    promptVersion:
      typeof body.promptVersion === 'string' && body.promptVersion.trim() ? body.promptVersion.trim() : undefined,
  }
}

export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const url = new URL(request.url)
    const conceptVersionId = url.searchParams.get('conceptVersionId')?.trim()
    if (!conceptVersionId) throw new Error('缺少 conceptVersionId 查询参数')

    const images = await new PrismaConceptImageRepository(prisma).listByConceptVersion(
      context.tenantId,
      conceptVersionId,
    )
    return ok({
      tenantId: context.tenantId,
      images: images.map((image) => ({ ...image, createdAt: image.createdAt.toISOString() })),
    })
  } catch (error) {
    return failFromError(error, 'CONCEPT_IMAGES_READ_FAILED', '概念图读取失败')
  }
}

export async function POST(request: Request) {
  const queue = createJobQueue()
  try {
    const context = await getServerAuthContext(request)
    const body = parseBody(await request.json().catch(() => undefined))
    const useCase = new EnqueueConceptImageUseCase(
      new PrismaConceptImageRepository(prisma),
      new PrismaJobRecordRepository(prisma),
      queue,
      new PrismaAuditSink(prisma),
    )
    const result = await useCase.execute(context, body)
    return ok(result, { status: 202 })
  } catch (error) {
    return failFromError(error, 'CONCEPT_IMAGE_ENQUEUE_FAILED', '概念图生成入队失败', 400)
  } finally {
    await queue.close()
  }
}
