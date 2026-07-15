/**
 * AI 3D 视觉探索领域契约。
 *
 * Visual3DConcept 是挂在 ConceptVersion 下的 AI_3D_CONCEPT 资产，仅供造型、材质效果、
 * 多角度观察和创意评审。视觉材质是表现层预设，与工程材料库解耦，绝不写入 Material。
 * 生成过程异步执行，并记录 provider/model/promptVersion/params/cost/actor 以便追溯。
 */

export type Visual3DStatus = 'QUEUED' | 'GENERATING' | 'READY' | 'FAILED'

export interface Visual3DRender {
  angle: string
  storageKey: string
  mimeType: string
}

/** 视觉材质预设：仅影响渲染观感，命名与工程材料解耦，不建立自动映射。 */
export interface Visual3DMaterialPreset {
  name: string
  finish: string
  color: string
}

export interface Visual3DGenerationResult {
  provider: string
  model: string
  modelVersion: string
  cost: string
  currency: string
  renders: Visual3DRender[]
  materialPresets: Visual3DMaterialPreset[]
}

export interface Visual3DGenerationRequest {
  tenantId: string
  visual3DId: string
  conceptVersionId: string
  prompt: string
  promptVersion: string
  params?: Readonly<Record<string, unknown>>
}

/** 3D 视觉生成 Provider。输出仅为视觉资产，不产出工程几何。 */
export interface Visual3DProvider {
  readonly provider: string
  generate(request: Visual3DGenerationRequest): Promise<Visual3DGenerationResult>
}

export interface CreateVisual3DInput {
  conceptVersionId: string
  prompt: string
  promptVersion: string
  params?: Readonly<Record<string, unknown>>
  actorId: string
}

export interface Visual3DReadyInput {
  provider: string
  model: string
  modelVersion: string
  cost: string
  currency: string
  renders: Visual3DRender[]
  materialPresets: Visual3DMaterialPreset[]
}

export interface Visual3DSummary {
  id: string
  status: Visual3DStatus
  assetClass: string
  prompt: string
  selected: boolean
  model: string | null
  cost: string | null
  currency: string | null
  renders: Visual3DRender[]
  materialPresets: Visual3DMaterialPreset[]
  error: string | null
  createdAt: Date
}

export interface Visual3DRepository {
  /** 校验 ConceptVersion 属于该租户。 */
  conceptVersionExists(tenantId: string, conceptVersionId: string): Promise<boolean>
  create(tenantId: string, input: CreateVisual3DInput): Promise<{ id: string }>
  markGenerating(tenantId: string, id: string): Promise<void>
  markReady(tenantId: string, id: string, input: Visual3DReadyInput): Promise<void>
  markFailed(tenantId: string, id: string, error: string): Promise<void>
  listByConceptVersion(tenantId: string, conceptVersionId: string): Promise<Visual3DSummary[]>
  /** 在同一 ConceptVersion 内将某个视觉概念标记为选中方向（互斥）。 */
  setSelected(tenantId: string, id: string): Promise<void>
}
