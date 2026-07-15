import { describe, expect, it } from 'vitest'
import {
  AssetPromotionError,
  NotForManufacturingError,
  assertNoEngineeringPromotion,
  assertNotForManufacturing,
  canEnterEngineeringGate,
  isAssetClass,
} from '@/modules/visual-3d/domain/asset-classification'

describe('asset classification', () => {
  it('recognizes the three asset classes', () => {
    expect(isAssetClass('AI_3D_CONCEPT')).toBe(true)
    expect(isAssetClass('DESIGN_REFERENCE')).toBe(true)
    expect(isAssetClass('ENGINEERING_FILE')).toBe(true)
    expect(isAssetClass('SOMETHING_ELSE')).toBe(false)
  })

  it('only ENGINEERING_FILE can enter the engineering gate', () => {
    expect(canEnterEngineeringGate('ENGINEERING_FILE')).toBe(true)
    expect(canEnterEngineeringGate('AI_3D_CONCEPT')).toBe(false)
    expect(canEnterEngineeringGate('DESIGN_REFERENCE')).toBe(false)
  })

  it('forbids promoting a visual/reference asset to an engineering file', () => {
    expect(() => assertNoEngineeringPromotion('AI_3D_CONCEPT', 'ENGINEERING_FILE')).toThrow(AssetPromotionError)
    expect(() => assertNoEngineeringPromotion('DESIGN_REFERENCE', 'ENGINEERING_FILE')).toThrow(
      AssetPromotionError,
    )
  })

  it('allows a no-op class assignment', () => {
    expect(() => assertNoEngineeringPromotion('ENGINEERING_FILE', 'ENGINEERING_FILE')).not.toThrow()
    expect(() => assertNoEngineeringPromotion('AI_3D_CONCEPT', 'AI_3D_CONCEPT')).not.toThrow()
  })

  it('rejects using a 3D visual concept for manufacturing', () => {
    expect(() => assertNotForManufacturing('AI_3D_CONCEPT')).toThrow(NotForManufacturingError)
    expect(() => assertNotForManufacturing('DESIGN_REFERENCE')).toThrow(NotForManufacturingError)
    expect(() => assertNotForManufacturing('ENGINEERING_FILE')).not.toThrow()
  })
})
