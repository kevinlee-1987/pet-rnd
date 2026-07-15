/**
 * 属性相似打分(第一版:基于 AI 解析的多维属性重叠)。
 * 真实视觉 embedding 相似留待接真实视觉模型时升级;当前用可解释的加权重叠。
 */

export interface ProductAttributes {
  category: string | null
  style: string | null
  priceTier: string | null
  audience: string | null
  material: string | null
  tags: string[]
  colorPalette: string[]
}

const WEIGHTS = {
  category: 5,
  style: 3,
  priceTier: 2,
  audience: 2,
  material: 2,
  tag: 1,
  color: 1,
} as const

function eq(a: string | null, b: string | null): boolean {
  return !!a && !!b && a === b
}

function overlapCount(a: readonly string[], b: readonly string[]): number {
  const set = new Set(a)
  let n = 0
  for (const item of b) if (set.has(item)) n += 1
  return n
}

/** target 与 candidate 的相似分(≥0)。分越高越相似。 */
export function similarityScore(target: ProductAttributes, candidate: ProductAttributes): number {
  let score = 0
  if (eq(target.category, candidate.category)) score += WEIGHTS.category
  if (eq(target.style, candidate.style)) score += WEIGHTS.style
  if (eq(target.priceTier, candidate.priceTier)) score += WEIGHTS.priceTier
  if (eq(target.audience, candidate.audience)) score += WEIGHTS.audience
  if (eq(target.material, candidate.material)) score += WEIGHTS.material
  score += overlapCount(target.tags, candidate.tags) * WEIGHTS.tag
  score += overlapCount(target.colorPalette, candidate.colorPalette) * WEIGHTS.color
  return score
}
