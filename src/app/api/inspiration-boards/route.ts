import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { InspirationBoardService } from '@/modules/intelligence/application/inspiration-board-service'
import { PrismaInspirationBoardRepository } from '@/modules/intelligence/infrastructure/prisma-inspiration-board-repository'
import { failFromError, getServerAuthContext } from '../_shared/auth'
import { ok } from '../_shared/json'

export const dynamic = 'force-dynamic'

interface CreateBody {
  name?: unknown
  note?: unknown
}

function parseBody(value: unknown): { name: string; note?: string } {
  if (!value || typeof value !== 'object') throw new Error('请求体不能为空')
  const body = value as CreateBody
  if (typeof body.name !== 'string' || !body.name.trim()) throw new Error('灵感板名称不能为空')
  return {
    name: body.name.trim(),
    note: typeof body.note === 'string' && body.note.trim() ? body.note.trim() : undefined,
  }
}

export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const boards = await new PrismaInspirationBoardRepository(prisma).list(context.tenantId, 50)
    return ok({
      tenantId: context.tenantId,
      boards: boards.map((board) => ({ ...board, createdAt: board.createdAt.toISOString() })),
    })
  } catch (error) {
    return failFromError(error, 'BOARDS_READ_FAILED', '灵感板读取失败')
  }
}

export async function POST(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const body = parseBody(await request.json().catch(() => undefined))
    const service = new InspirationBoardService(
      new PrismaInspirationBoardRepository(prisma),
      new PrismaAuditSink(prisma),
    )
    const result = await service.create(context, body)
    return ok(result, { status: 201 })
  } catch (error) {
    return failFromError(error, 'BOARD_CREATE_FAILED', '灵感板创建失败', 400)
  }
}
