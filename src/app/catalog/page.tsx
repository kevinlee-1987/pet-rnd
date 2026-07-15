import { prisma } from '@/infrastructure/prisma/client'
import { PrismaCatalogRepository } from '@/modules/supply-chain/infrastructure/prisma-catalog-repository'
import { tryGetPageAuthContext } from '../api/_shared/auth'
import { SignInNotice } from '../_shared/sign-in-notice'
import { AppShell } from '../_shell/app-shell'
import { CatalogSection } from './catalog-section'

export const dynamic = 'force-dynamic'

export default async function CatalogPage() {
  const context = await tryGetPageAuthContext()
  if (!context) return <SignInNotice />

  const repo = new PrismaCatalogRepository(prisma)
  const [materials, components, processes, suppliers] = await Promise.all([
    repo.listMaterials(context.tenantId, 100),
    repo.listComponents(context.tenantId, 100),
    repo.listProcesses(context.tenantId, 100),
    repo.listSuppliers(context.tenantId, 100),
  ])

  return (
    <AppShell active="catalog">
      <div className="px-4 py-6 md:px-7 md:py-8">
        <div className="mb-6">
          <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-brand">Supply chain library</p>
          <h1 className="mt-2 text-[clamp(24px,3.4vw,32px)] font-semibold tracking-tight">供应链库</h1>
          <p className="mt-2 max-w-[62ch] text-sm text-ink-dim">
            企业可复用的材料、配件、工艺与供应商。它们是 BOM 的物料来源与询价对象,按租户隔离、编号唯一。
          </p>
        </div>

        <div className="grid items-start gap-5 lg:grid-cols-2">
          <CatalogSection
            title="材料库"
            items={materials}
            cost
            endpoint="/api/materials"
            fields={[
              { key: 'code', placeholder: '编号 MAT-001', label: '编号' },
              { key: 'name', placeholder: '名称', label: '名称' },
              { key: 'category', placeholder: '类别 面料/五金…', label: '类别' },
              { key: 'unitCost', placeholder: '单位成本', label: '单位成本' },
              { key: 'currency', placeholder: '币种 CNY', label: '币种' },
            ]}
          />
          <CatalogSection
            title="配件库"
            items={components}
            cost
            endpoint="/api/components"
            fields={[
              { key: 'code', placeholder: '编号 CMP-001', label: '编号' },
              { key: 'name', placeholder: '名称', label: '名称' },
              { key: 'category', placeholder: '类别 拉链/扣具…', label: '类别' },
              { key: 'unitCost', placeholder: '单位成本', label: '单位成本' },
              { key: 'currency', placeholder: '币种 CNY', label: '币种' },
            ]}
          />
          <CatalogSection
            title="工艺库"
            items={processes}
            endpoint="/api/processes"
            fields={[
              { key: 'code', placeholder: '编号 PRC-001', label: '编号' },
              { key: 'name', placeholder: '名称 车缝/注塑…', label: '名称' },
              { key: 'category', placeholder: '类别', label: '类别' },
            ]}
          />
          <CatalogSection
            title="供应商库"
            items={suppliers}
            endpoint="/api/suppliers"
            fields={[
              { key: 'code', placeholder: '编号 SUP-001', label: '编号' },
              { key: 'name', placeholder: '供应商名称', label: '名称' },
              { key: 'rating', placeholder: '评分 0–5', label: '评分' },
            ]}
          />
        </div>
      </div>
    </AppShell>
  )
}
