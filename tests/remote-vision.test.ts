import { describe, expect, it } from 'vitest'
import { coerceAnalysis } from '@/modules/product-library/infrastructure/remote-vision-provider'

describe('coerceAnalysis — normalize model output', () => {
  it('passes through a well-formed 9-dimension object', () => {
    const a = coerceAnalysis(
      {
        category: '宠物窝',
        style: '北欧极简',
        priceTier: '中高端',
        audience: '都市养宠青年',
        material: '实木',
        structure: '半封闭舱体',
        functionDesign: '透气防滑',
        sellingPoint: '像家具的猫窝',
        colorPalette: ['#e8e3d8', '#6b7d72'],
        tags: ['宠物窝', '北欧极简'],
      },
      'qwen-vl-max',
    )
    expect(a.category).toBe('宠物窝')
    expect(a.priceTier).toBe('中高端')
    expect(a.colorPalette).toEqual(['#e8e3d8', '#6b7d72'])
    expect(a.model).toBe('qwen-vl-max')
  })

  it('fills safe defaults for missing fields', () => {
    const a = coerceAnalysis({ category: '出行携带' }, 'm')
    expect(a.category).toBe('出行携带')
    expect(a.priceTier).toBe('中高端')
    expect(a.colorPalette.length).toBeGreaterThanOrEqual(2)
    expect(a.tags).toEqual(['出行携带'])
  })

  it('drops invalid palette entries and normalizes hex prefix', () => {
    const a = coerceAnalysis({ colorPalette: ['e8e3d8', 'not-a-color', '#6b7d72'] }, 'm')
    expect(a.colorPalette).toEqual(['#e8e3d8', '#6b7d72'])
  })

  it('handles a non-object gracefully', () => {
    const a = coerceAnalysis('garbage', 'm')
    expect(a.category).toBe('未分类')
    expect(a.model).toBe('m')
  })
})
