import { describe, expect, it } from 'vitest'
import { analysisFilter } from '@/modules/product-library/infrastructure/prisma-product-library-repository'

describe('facet linkage — analysisFilter', () => {
  it('applies all active filters when nothing is excluded', () => {
    const where = analysisFilter({ category: '宠物窝', style: '北欧极简' })
    expect(where).toEqual({ category: '宠物窝', style: '北欧极简' })
  })

  it('excludes the given dimension so its own facet counts stay switchable', () => {
    // 统计"品类"维度时,排除品类自身筛选,但保留风格筛选。
    const where = analysisFilter({ category: '宠物窝', style: '北欧极简' }, 'category')
    expect(where).toEqual({ style: '北欧极简' })
    expect(where.category).toBeUndefined()
  })

  it('ignores empty filters', () => {
    expect(analysisFilter({})).toEqual({})
    expect(analysisFilter({ category: '', style: '日式原木' })).toEqual({ style: '日式原木' })
  })

  it('excludes only the named dimension, keeping the rest', () => {
    const where = analysisFilter(
      { category: 'A', style: 'B', priceTier: 'C', audience: 'D', material: 'E' },
      'style',
    )
    expect(where).toEqual({ category: 'A', priceTier: 'C', audience: 'D', material: 'E' })
  })
})
