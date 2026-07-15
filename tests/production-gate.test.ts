import { describe, expect, it } from 'vitest'
import { evaluateProductionGate, type ProductionGateInput } from '@/modules/intellectual-property/domain/production-gate'

const complete: ProductionGateInput = {
  approvedConceptVersionId: 'cv',
  frozenDefinitionVersionId: 'def',
  frozenBomVersionId: 'bom',
  approvedFinalSampleId: 'sample',
  requiredTestsPassed: true,
  ownershipComplete: true,
  ipClearanceId: 'clr',
  openRiskLevels: [],
}

describe('production readiness gate', () => {
  it('allows when every requirement is satisfied', () => {
    const result = evaluateProductionGate(complete)
    expect(result.allowed).toBe(true)
    expect(result.reasons).toEqual([])
  })

  it('treats GREEN/YELLOW open risks as acceptable', () => {
    const result = evaluateProductionGate({ ...complete, openRiskLevels: ['GREEN', 'YELLOW'] })
    expect(result.allowed).toBe(true)
  })

  it('blocks on any open ORANGE or RED risk', () => {
    expect(evaluateProductionGate({ ...complete, openRiskLevels: ['ORANGE'] }).allowed).toBe(false)
    expect(evaluateProductionGate({ ...complete, openRiskLevels: ['GREEN', 'RED'] }).allowed).toBe(false)
  })

  it('lists a reason for each missing signal', () => {
    const cases: Array<[Partial<ProductionGateInput>, string]> = [
      [{ approvedConceptVersionId: undefined }, '缺少已批准的概念版本'],
      [{ frozenDefinitionVersionId: undefined }, '缺少已冻结的产品定义'],
      [{ frozenBomVersionId: undefined }, '缺少已冻结的 BOM'],
      [{ approvedFinalSampleId: undefined }, '缺少已批准的最终样品'],
      [{ requiredTestsPassed: false }, '必要测试尚未通过'],
      [{ ownershipComplete: false }, '权属与贡献记录不完整'],
      [{ ipClearanceId: undefined }, '缺少知识产权放行记录'],
    ]
    for (const [patch, reason] of cases) {
      const result = evaluateProductionGate({ ...complete, ...patch })
      expect(result.allowed).toBe(false)
      expect(result.reasons).toContain(reason)
    }
  })

  it('accumulates all missing reasons at once', () => {
    const result = evaluateProductionGate({
      requiredTestsPassed: false,
      ownershipComplete: false,
      openRiskLevels: ['RED'],
    })
    expect(result.allowed).toBe(false)
    expect(result.reasons.length).toBeGreaterThanOrEqual(6)
  })
})
