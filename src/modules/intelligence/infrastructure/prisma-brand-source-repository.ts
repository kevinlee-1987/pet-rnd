import type { PrismaClient } from '@prisma/client'
import type { BrandSource, BrandSourceRepository } from '../domain/brand-source'

export class PrismaBrandSourceRepository implements BrandSourceRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(tenantId: string, brandId: string): Promise<BrandSource | null> {
    return this.prisma.brand.findFirst({
      where: {
        id: brandId,
        tenantId,
      },
      select: {
        id: true,
        tenantId: true,
        name: true,
        domain: true,
        enabled: true,
        policy: true,
      },
    })
  }
}
