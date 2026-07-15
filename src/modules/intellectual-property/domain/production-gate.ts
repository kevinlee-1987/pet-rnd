export type IPRiskLevel = 'GREEN' | 'YELLOW' | 'ORANGE' | 'RED'

export interface ProductionGateInput {
  approvedConceptVersionId?: string
  frozenDefinitionVersionId?: string
  frozenBomVersionId?: string
  approvedFinalSampleId?: string
  requiredTestsPassed: boolean
  ownershipComplete: boolean
  ipClearanceId?: string
  openRiskLevels: readonly IPRiskLevel[]
}

export interface ProductionGateResult {
  allowed: boolean
  reasons: string[]
}

export function evaluateProductionGate(input: ProductionGateInput): ProductionGateResult {
  const reasons: string[] = []
  if (!input.approvedConceptVersionId) reasons.push('缺少已批准的概念版本')
  if (!input.frozenDefinitionVersionId) reasons.push('缺少已冻结的产品定义')
  if (!input.frozenBomVersionId) reasons.push('缺少已冻结的 BOM')
  if (!input.approvedFinalSampleId) reasons.push('缺少已批准的最终样品')
  if (!input.requiredTestsPassed) reasons.push('必要测试尚未通过')
  if (!input.ownershipComplete) reasons.push('权属与贡献记录不完整')
  if (!input.ipClearanceId) reasons.push('缺少知识产权放行记录')
  if (input.openRiskLevels.some((level) => level === 'ORANGE' || level === 'RED')) {
    reasons.push('存在未关闭的高风险知识产权事项')
  }
  return { allowed: reasons.length === 0, reasons }
}
