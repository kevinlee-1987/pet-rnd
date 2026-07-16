import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import { prisma } from '@/infrastructure/prisma/client'
import { PrismaProductLibraryRepository } from '@/modules/product-library/infrastructure/prisma-product-library-repository'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import { failFromError, getServerAuthContext } from '../../../_shared/auth'
import { ok } from '../../../_shared/json'

export const dynamic = 'force-dynamic'

/** 隐藏/取消隐藏单个产品(噪音剔除,可逆)。需 source.manage。 */
export async function POST(request: Request, { params }: { params: Promise<{ productId: string }> }) {
  try {
    const context = await getServerAuthContext(request)
    assertAuthorized(context, 'source.manage')
    const { productId } = await params
    const body = (await request.json().catch(() => ({}))) as { hidden?: unknown }
    const hidden = body.hidden !== false // 默认隐藏
    const count = await new PrismaProductLibraryRepository(prisma).setHidden(context.tenantId, productId, hidden)
    if (count === 0) throw new Error('产品不存在或不属于当前租户')
    await new PrismaAuditSink(prisma).record(
      auditEventFromContext(context, { action: hidden ? 'product.hidden' : 'product.unhidden', entityType: 'SourceProduct', entityId: productId, metadata: {} }),
    )
    return ok({ productId, hidden })
  } catch (error) {
    return failFromError(error, 'PRODUCT_HIDE_FAILED', '隐藏失败', 400)
  }
}
