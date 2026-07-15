/**
 * 供应链参考库领域契约：材料 / 配件 / 工艺 / 供应商。
 * 全部租户级、code 在租户内唯一；金额与评分用字符串承载（底层 Decimal），避免浮点误差。
 * 这些是 BOM 的物料来源与询价对象，本身不含项目状态。
 */

export interface CatalogItemInput {
  code: string
  name: string
  category: string
  spec?: Readonly<Record<string, unknown>>
  unitCost?: string
  currency?: string
}

export interface CatalogItemView {
  id: string
  code: string
  name: string
  category: string
  unitCost: string | null
  currency: string | null
  createdAt: Date
}

export interface ProcessInput {
  code: string
  name: string
  category: string
  constraints?: Readonly<Record<string, unknown>>
  risks?: Readonly<Record<string, unknown>>
}

export interface ProcessView {
  id: string
  code: string
  name: string
  category: string
  createdAt: Date
}

export interface SupplierInput {
  code: string
  name: string
  capabilities?: Readonly<Record<string, unknown>>
  rating?: string
}

export interface SupplierView {
  id: string
  code: string
  name: string
  rating: string | null
  createdAt: Date
}

export interface CatalogRepository {
  createMaterial(tenantId: string, input: CatalogItemInput): Promise<{ id: string }>
  listMaterials(tenantId: string, limit: number): Promise<CatalogItemView[]>
  createComponent(tenantId: string, input: CatalogItemInput): Promise<{ id: string }>
  listComponents(tenantId: string, limit: number): Promise<CatalogItemView[]>
  createProcess(tenantId: string, input: ProcessInput): Promise<{ id: string }>
  listProcesses(tenantId: string, limit: number): Promise<ProcessView[]>
  createSupplier(tenantId: string, input: SupplierInput): Promise<{ id: string }>
  listSuppliers(tenantId: string, limit: number): Promise<SupplierView[]>
}
