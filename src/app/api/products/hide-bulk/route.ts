import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import { prisma } from '@/infrastructure/prisma/client'
import type { LibraryFilters } from '@/modules/product-library/domain/product-library'
import { PrismaProductLibraryRepository } from '@/modules/product-library/infrastructure/prisma-product-library-repository'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import { failFromError, getServerAuthContext } from '../../_shared/auth'
import { ok } from '../../_shared/json'

export const dynamic = 'force-dynamic'

const FILTER_KEYS = ['category', 'style', 'priceTier', 'audience', 'material'] as const

/** 按当前筛选批量隐藏/取消隐藏(如把不想要的整个品类一键隐藏)。需 source.manage。 */
export async function POST(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    assertAuthorized(context, 'source.manage')
    const body = (await request.json().catch(() => ({}))) as { filters?: Record<string, unknown>; hidden?: unknown }
    const hidden = body.hidden !== false
    const filters: LibraryFilters = {}
    for (const k of FILTER_KEYS) {
      const v = body.filters?.[k]
      if (typeof v === 'string' && v.trim()) filters[k] = v.trim()
    }
    // 安全阀:取消隐藏可无筛选(恢复全部);批量隐藏必须带筛选,避免误隐藏整库。
    if (hidden && Object.keys(filters).length === 0) throw new Error('批量隐藏必须至少指定一个筛选条件')

    const count = await new PrismaProductLibraryRepository(prisma).setHiddenByFilters(context.tenantId, filters, hidden)
    await new PrismaAuditSink(prisma).record(
      auditEventFromContext(context, { action: hidden ? 'product.bulk-hidden' : 'product.bulk-unhidden', entityType: 'SourceProduct', entityId: 'bulk', metadata: { filters, count } }),
    )
    return ok({ hidden, count })
  } catch (error) {
    return failFromError(error, 'PRODUCT_BULK_HIDE_FAILED', '批量隐藏失败', 400)
  }
}
