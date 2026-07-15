/**
 * 资产用途三分类（v0.2，见 docs/3D_VISUAL_CONCEPT.md）。三类语义、存储分区、晋升规则彼此独立。
 *
 * - AI_3D_CONCEPT：AI 生成的 3D 视觉概念，仅供观察与评审，强制标注「不可用于工程与制造」。
 * - DESIGN_REFERENCE：人工整理的设计参考，供设计推敲。
 * - ENGINEERING_FILE：正式工程文件，仅由合格人员在系统外产出后受控挂载。
 *
 * 核心约束：三类不可自动互转；AI_3D_CONCEPT / DESIGN_REFERENCE 不得晋升为 ENGINEERING_FILE；
 * 只有 ENGINEERING_FILE 可进入工程/制造门禁。
 */
export const assetClasses = ['AI_3D_CONCEPT', 'DESIGN_REFERENCE', 'ENGINEERING_FILE'] as const

export type AssetClass = (typeof assetClasses)[number]

export function isAssetClass(value: string): value is AssetClass {
  return (assetClasses as readonly string[]).includes(value)
}

export class AssetPromotionError extends Error {
  constructor(from: string, to: string) {
    super(`资产不可从 ${from} 晋升为 ${to}`)
    this.name = 'AssetPromotionError'
  }
}

export class NotForManufacturingError extends Error {
  constructor(assetClass: string) {
    super(`${assetClass} 是视觉/参考资产，不可用于工程与制造`)
    this.name = 'NotForManufacturingError'
  }
}

/** 只有 ENGINEERING_FILE 能进入工程/制造门禁。 */
export function canEnterEngineeringGate(assetClass: AssetClass): boolean {
  return assetClass === 'ENGINEERING_FILE'
}

/** 禁止把视觉/参考资产晋升为工程文件（不允许自动互转）。 */
export function assertNoEngineeringPromotion(from: AssetClass, to: AssetClass): void {
  if (from === to) return
  if (to === 'ENGINEERING_FILE') throw new AssetPromotionError(from, to)
}

/** 断言该资产不得用于工程与制造；非 ENGINEERING_FILE 一律拒绝。 */
export function assertNotForManufacturing(assetClass: AssetClass): void {
  if (!canEnterEngineeringGate(assetClass)) throw new NotForManufacturingError(assetClass)
}

/** 强制展示给用户的标注文案。 */
export const AI_3D_CONCEPT_NOTICE = '视觉概念，不可用于工程与制造'
