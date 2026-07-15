import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import { SaveInspirationFromSnapshotUseCase } from '@/modules/intelligence/application/save-inspiration-from-snapshot'
import { PrismaInspirationRepository } from '@/modules/intelligence/infrastructure/prisma-inspiration-repository'
import { failFromError, getServerAuthContext } from '../_shared/auth'
import { ok } from '../_shared/json'

export const dynamic = 'force-dynamic'

interface SaveBody {
  snapshotId?: unknown
  note?: unknown
}

function parseBody(value: unknown): { snapshotId: string; note?: string } {
  if (!value || typeof value !== 'object') throw new Error('请求体不能为空')
  const body = value as SaveBody
  if (typeof body.snapshotId !== 'string' || !body.snapshotId.trim()) {
    throw new Error('snapshotId 不能为空')
  }
  return {
    snapshotId: body.snapshotId.trim(),
    note: typeof body.note === 'string' && body.note.trim() ? body.note.trim() : undefined,
  }
}

export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const items = await new PrismaInspirationRepository(prisma).listByTenant(context.tenantId, 50)

    return ok({
      tenantId: context.tenantId,
      inspirations: items.map((item) => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
      })),
    })
  } catch (error) {
    return failFromError(error, 'INSPIRATIONS_READ_FAILED', '灵感读取失败')
  }
}

export async function POST(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    assertAuthorized(context, 'inspiration.write')
    const body = parseBody(await request.json().catch(() => undefined))

    const useCase = new SaveInspirationFromSnapshotUseCase(
      new PrismaInspirationRepository(prisma),
      new PrismaAuditSink(prisma),
    )
    const saved = await useCase.execute(context, body)

    return ok(saved, { status: 201 })
  } catch (error) {
    return failFromError(error, 'INSPIRATION_SAVE_FAILED', '灵感收藏失败', 400)
  }
}
