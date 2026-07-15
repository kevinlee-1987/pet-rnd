import { NextResponse } from 'next/server'
import { prisma } from '@/infrastructure/prisma/client'

export const dynamic = 'force-dynamic'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, x-ingest-token',
  'Access-Control-Max-Age': '86400',
}
function json(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: CORS })
}
export function crawlAuthOk(request: Request): boolean {
  const expected = process.env.INGEST_TOKEN?.trim()
  const provided = request.headers.get('x-ingest-token')?.trim()
  if (expected) return provided === expected
  return process.env.NODE_ENV !== 'production'
}
export function crawlTenantId(): string {
  return process.env.INGEST_TENANT_ID?.trim() || process.env.DEV_TENANT_ID?.trim() || 'tenant_dev_pet_rnd'
}

export function OPTIONS(): NextResponse {
  return new NextResponse(null, { status: 204, headers: CORS })
}

/** 扩展领取下一个待抓取任务(原子置为 running,避免多标签重复领取)。 */
export async function POST(request: Request): Promise<NextResponse> {
  if (!crawlAuthOk(request)) return json({ ok: false, error: '令牌无效' }, 401)
  const tenantId = crawlTenantId()
  try {
    const task = await prisma.$transaction(async (tx) => {
      const next = await tx.crawlTask.findFirst({
        where: { tenantId, status: 'pending' },
        orderBy: { createdAt: 'asc' },
        select: { id: true, domain: true },
      })
      if (!next) return null
      await tx.crawlTask.update({ where: { id: next.id }, data: { status: 'running', message: null } })
      return next
    })
    const remaining = await prisma.crawlTask.count({ where: { tenantId, status: 'pending' } })
    return json({ ok: true, task, remaining })
  } catch (error) {
    return json({ ok: false, error: error instanceof Error ? error.message : '领取失败' }, 500)
  }
}
