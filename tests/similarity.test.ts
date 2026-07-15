import { describe, expect, it } from 'vitest'
import { similarityScore, type ProductAttributes } from '@/modules/product-library/domain/similarity'

const base: ProductAttributes = {
  category: '宠物窝',
  style: '北欧极简',
  priceTier: '中高端',
  audience: '高端猫主',
  material: '实木',
  tags: ['宠物窝', '北欧极简'],
  colorPalette: ['#e8e3d8', '#6b7d72'],
}

describe('similarity score', () => {
  it('scores an identical product highest', () => {
    const self = similarityScore(base, base)
    const other = similarityScore(base, { ...base, category: '出行携带', style: '户外机能', tags: [], colorPalette: [] })
    expect(self).toBeGreaterThan(other)
  })

  it('weights category match above style match', () => {
    const sameCategory = similarityScore(base, {
      category: '宠物窝', style: '日式原木', priceTier: '大众', audience: '多宠家庭', material: 'ABS', tags: [], colorPalette: [],
    })
    const sameStyle = similarityScore(base, {
      category: '出行携带', style: '北欧极简', priceTier: '大众', audience: '多宠家庭', material: 'ABS', tags: [], colorPalette: [],
    })
    expect(sameCategory).toBeGreaterThan(sameStyle) // 品类权重(5) > 风格(3)
  })

  it('adds points for tag and color overlap', () => {
    const noOverlap = similarityScore(base, {
      category: null, style: null, priceTier: null, audience: null, material: null, tags: ['无关'], colorPalette: ['#000000'],
    })
    const withOverlap = similarityScore(base, {
      category: null, style: null, priceTier: null, audience: null, material: null,
      tags: ['宠物窝'], colorPalette: ['#e8e3d8'],
    })
    expect(withOverlap).toBeGreaterThan(noOverlap)
    expect(noOverlap).toBe(0)
  })

  it('returns 0 when nothing matches', () => {
    expect(
      similarityScore(base, {
        category: 'x', style: 'y', priceTier: 'z', audience: 'w', material: 'm', tags: ['q'], colorPalette: ['#111111'],
      }),
    ).toBe(0)
  })

  it('ignores null attributes on both sides', () => {
    const nulls: ProductAttributes = { category: null, style: null, priceTier: null, audience: null, material: null, tags: [], colorPalette: [] }
    expect(similarityScore(nulls, nulls)).toBe(0)
  })
})
