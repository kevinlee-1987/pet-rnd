import { describe, expect, it } from 'vitest'
import { canonicalAudience, canonicalMaterial, canonicalStyle, normalizeFacets } from '@/modules/product-library/domain/facet-normalize'

describe('材质归一', () => {
  it('把发散材质收敛到标准桶', () => {
    expect(canonicalMaterial('600D 牛津布')).toBe('涤纶牛津')
    expect(canonicalMaterial('聚酯纤维')).toBe('涤纶牛津')
    expect(canonicalMaterial('涤纶')).toBe('涤纶牛津')
    expect(canonicalMaterial('尼龙')).toBe('尼龙')
    expect(canonicalMaterial('羊羔绒')).toBe('绒毛针织')
    expect(canonicalMaterial('针织')).toBe('绒毛针织')
    expect(canonicalMaterial('ABS')).toBe('塑料橡胶')
    expect(canonicalMaterial('硅胶')).toBe('塑料橡胶')
    expect(canonicalMaterial('实木')).toBe('木竹')
    expect(canonicalMaterial('陶瓷')).toBe('陶瓷玻璃')
    expect(canonicalMaterial('玻璃')).toBe('陶瓷玻璃')
    expect(canonicalMaterial('不锈钢')).toBe('金属')
    expect(canonicalMaterial('皮革')).toBe('皮革')
    expect(canonicalMaterial('亚麻')).toBe('棉麻帆布')
    expect(canonicalMaterial('棉')).toBe('棉麻帆布')
    expect(canonicalMaterial('未标注')).toBe('其他')
    expect(canonicalMaterial(null)).toBe(null)
    expect(canonicalMaterial('  ')).toBe(null)
  })

  it('牛津布(含"布")归到涤纶牛津而非棉麻(顺序正确)', () => {
    expect(canonicalMaterial('牛津布')).toBe('涤纶牛津')
  })
})

describe('风格归一', () => {
  it('收敛发散风格', () => {
    expect(canonicalStyle('ins 奶油')).toBe('奶油风')
    expect(canonicalStyle('北欧极简')).toBe('简约')
    expect(canonicalStyle('科技极简')).toBe('简约') // 含极简,优先简约
    expect(canonicalStyle('户外机能')).toBe('户外运动')
    expect(canonicalStyle('日式原木')).toBe('自然原木')
    expect(canonicalStyle('侘寂')).toBe('自然原木')
    expect(canonicalStyle('可爱')).toBe('可爱卡通')
    expect(canonicalStyle('复古')).toBe('经典时尚')
    expect(canonicalStyle('轻奢')).toBe('轻奢')
    expect(canonicalStyle('未标注')).toBe('其他')
  })
})

describe('人群归一', () => {
  it('收敛发散人群', () => {
    expect(canonicalAudience('高端猫主')).toBe('养猫人群') // 含猫,优先养猫
    expect(canonicalAudience('养狗人士')).toBe('养狗人群')
    expect(canonicalAudience('水族爱好者')).toBe('水族爱好者')
    expect(canonicalAudience('都市养宠青年')).toBe('都市青年')
    expect(canonicalAudience('精致养宠人群')).toBe('精致养宠')
    expect(canonicalAudience('多宠家庭')).toBe('多宠家庭')
    expect(canonicalAudience('儿童')).toBe('儿童家庭')
    expect(canonicalAudience('通用')).toBe('通用')
    expect(canonicalAudience('宠物主人')).toBe('通用')
  })
})

describe('normalizeFacets', () => {
  it('只动 material/style/audience,不动 category/priceTier', () => {
    const out = normalizeFacets({ category: '项圈牵引', priceTier: '大众', material: '600D 牛津布', style: '北欧极简', audience: '高端猫主' } as Record<string, string>)
    expect(out.material).toBe('涤纶牛津')
    expect(out.style).toBe('简约')
    expect(out.audience).toBe('养猫人群')
    expect(out.category).toBe('项圈牵引')
    expect(out.priceTier).toBe('大众')
  })
})
