import { prisma } from '@/infrastructure/prisma/client'
import { failFromError, getServerAuthContext } from '../_shared/auth'
import { ok } from '../_shared/json'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const products = await prisma.sourceProduct.findMany({
      where: { tenantId: context.tenantId },
      orderBy: { lastSeenAt: 'desc' },
      take: 50,
      select: {
        id: true,
        externalId: true,
        canonicalUrl: true,
        firstSeenAt: true,
        lastSeenAt: true,
        brand: {
          select: {
            id: true,
            name: true,
            domain: true,
          },
        },
        snapshots: {
          orderBy: { observedAt: 'desc' },
          take: 3,
          select: {
            id: true,
            title: true,
            description: true,
            price: true,
            currency: true,
            contentHash: true,
            observedAt: true,
          },
        },
      },
    })

    return ok({
      tenantId: context.tenantId,
      products: products.map((product) => ({
        ...product,
        firstSeenAt: product.firstSeenAt.toISOString(),
        lastSeenAt: product.lastSeenAt.toISOString(),
        snapshots: product.snapshots.map((snapshot) => ({
          ...snapshot,
          price: snapshot.price?.toString(),
          observedAt: snapshot.observedAt.toISOString(),
        })),
      })),
    })
  } catch (error) {
    return failFromError(error, 'SOURCE_PRODUCTS_READ_FAILED', '来源产品读取失败')
  }
}
