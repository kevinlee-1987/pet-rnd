import type { PrismaClient } from '@prisma/client'
import type {
  CreateInspirationBoardInput,
  InspirationBoardDetail,
  InspirationBoardRepository,
  InspirationBoardSummary,
} from '../domain/inspiration-board'

export class PrismaInspirationBoardRepository implements InspirationBoardRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(tenantId: string, input: CreateInspirationBoardInput): Promise<{ boardId: string }> {
    const board = await this.prisma.inspirationBoard.create({
      data: { tenantId, name: input.name, note: input.note },
      select: { id: true },
    })
    return { boardId: board.id }
  }

  async list(tenantId: string, limit: number): Promise<InspirationBoardSummary[]> {
    const boards = await this.prisma.inspirationBoard.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        name: true,
        note: true,
        createdAt: true,
        _count: { select: { items: true } },
      },
    })
    return boards.map((board) => ({
      id: board.id,
      name: board.name,
      note: board.note,
      itemCount: board._count.items,
      createdAt: board.createdAt,
    }))
  }

  async getDetail(tenantId: string, boardId: string): Promise<InspirationBoardDetail | null> {
    const board = await this.prisma.inspirationBoard.findFirst({
      where: { id: boardId, tenantId },
      select: {
        id: true,
        name: true,
        note: true,
        createdAt: true,
        items: {
          orderBy: { position: 'asc' },
          select: {
            position: true,
            inspiration: {
              select: {
                id: true,
                title: true,
                sourceProduct: {
                  select: {
                    canonicalUrl: true,
                    brand: { select: { name: true } },
                  },
                },
              },
            },
          },
        },
      },
    })
    if (!board) return null

    return {
      id: board.id,
      name: board.name,
      note: board.note,
      createdAt: board.createdAt,
      items: board.items.map((item) => ({
        inspirationId: item.inspiration.id,
        title: item.inspiration.title,
        sourceUrl: item.inspiration.sourceProduct?.canonicalUrl ?? null,
        brandName: item.inspiration.sourceProduct?.brand.name ?? null,
        position: item.position,
      })),
    }
  }

  async addItem(tenantId: string, boardId: string, inspirationId: string): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      const board = await transaction.inspirationBoard.findFirst({
        where: { id: boardId, tenantId },
        select: { id: true },
      })
      if (!board) throw new Error('灵感板不存在或不属于当前租户')

      const inspiration = await transaction.inspirationItem.findFirst({
        where: { id: inspirationId, tenantId },
        select: { id: true },
      })
      if (!inspiration) throw new Error('灵感不存在或不属于当前租户')

      const position = await transaction.boardItem.count({ where: { boardId } })
      await transaction.boardItem.upsert({
        where: { boardId_inspirationId: { boardId, inspirationId } },
        create: { boardId, inspirationId, position },
        update: {},
      })
    })
  }

  async removeItem(tenantId: string, boardId: string, inspirationId: string): Promise<void> {
    const board = await this.prisma.inspirationBoard.findFirst({
      where: { id: boardId, tenantId },
      select: { id: true },
    })
    if (!board) throw new Error('灵感板不存在或不属于当前租户')

    await this.prisma.boardItem.deleteMany({ where: { boardId, inspirationId } })
  }
}
