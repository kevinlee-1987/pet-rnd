import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { InspirationBoardService } from '@/modules/intelligence/application/inspiration-board-service'
import { PrismaInspirationBoardRepository } from '@/modules/intelligence/infrastructure/prisma-inspiration-board-repository'
import { failFromError, getServerAuthContext } from '../../../_shared/auth'
import { ok } from '../../../_shared/json'

export const dynamic = 'force-dynamic'

interface ItemBody {
  inspirationId?: unknown
}

function parseInspirationId(value: unknown): string {
  if (!value || typeof value !== 'object') throw new Error('请求体不能为空')
  const body = value as ItemBody
  if (typeof body.inspirationId !== 'string' || !body.inspirationId.trim()) {
    throw new Error('inspirationId 不能为空')
  }
  return body.inspirationId.trim()
}

function service() {
  return new InspirationBoardService(
    new PrismaInspirationBoardRepository(prisma),
    new PrismaAuditSink(prisma),
  )
}

export async function POST(request: Request, { params }: { params: Promise<{ boardId: string }> }) {
  const { boardId } = await params
  try {
    const context = await getServerAuthContext(request)
    const inspirationId = parseInspirationId(await request.json().catch(() => undefined))
    await service().addItem(context, boardId, inspirationId)
    return ok({ boardId, inspirationId }, { status: 201 })
  } catch (error) {
    return failFromError(error, 'BOARD_ADD_ITEM_FAILED', '加入灵感板失败', 400)
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ boardId: string }> }) {
  const { boardId } = await params
  try {
    const context = await getServerAuthContext(request)
    const inspirationId = parseInspirationId(await request.json().catch(() => undefined))
    await service().removeItem(context, boardId, inspirationId)
    return ok({ boardId, inspirationId })
  } catch (error) {
    return failFromError(error, 'BOARD_REMOVE_ITEM_FAILED', '移出灵感板失败', 400)
  }
}
