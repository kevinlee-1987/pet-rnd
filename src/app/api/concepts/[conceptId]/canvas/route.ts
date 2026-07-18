import type { Prisma } from '@prisma/client'
import { prisma } from '@/infrastructure/prisma/client'
import { canvasGraphSchema, parseCanvasGraph } from '@/modules/innovation/domain/concept-canvas'
import { failFromError, getServerAuthContext } from '../../../_shared/auth'
import { ok } from '../../../_shared/json'

export const dynamic = 'force-dynamic'

/** 校验概念归属当前租户，防越权读写别人的画布。 */
async function assertConceptOwned(tenantId: string, conceptId: string): Promise<void> {
  const concept = await prisma.productConcept.findFirst({
    where: { id: conceptId, tenantId },
    select: { id: true },
  })
  if (!concept) throw new Error('概念不存在或无权访问')
}

export async function GET(request: Request, { params }: { params: Promise<{ conceptId: string }> }) {
  const { conceptId } = await params
  try {
    const context = await getServerAuthContext(request)
    await assertConceptOwned(context.tenantId, conceptId)
    const canvas = await prisma.conceptCanvas.findUnique({
      where: { conceptId },
      select: { graph: true, updatedAt: true },
    })
    return ok({ conceptId, graph: parseCanvasGraph(canvas?.graph), updatedAt: canvas?.updatedAt ?? null })
  } catch (error) {
    return failFromError(error, 'CANVAS_READ_FAILED', '画布读取失败', 400)
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ conceptId: string }> }) {
  const { conceptId } = await params
  try {
    const context = await getServerAuthContext(request)
    await assertConceptOwned(context.tenantId, conceptId)
    const body = (await request.json().catch(() => ({}))) as { graph?: unknown }
    // zod 结果结构上是合法 JSON，但缺 Prisma 要求的索引签名，显式转 InputJsonValue。
    const graph = canvasGraphSchema.parse(body.graph) as unknown as Prisma.InputJsonValue
    const saved = await prisma.conceptCanvas.upsert({
      where: { conceptId },
      create: { tenantId: context.tenantId, conceptId, graph },
      update: { graph },
      select: { updatedAt: true },
    })
    return ok({ conceptId, updatedAt: saved.updatedAt })
  } catch (error) {
    return failFromError(error, 'CANVAS_SAVE_FAILED', '画布保存失败', 400)
  }
}
