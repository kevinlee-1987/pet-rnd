import type {
  ProductAnalysisResult,
  VisionAnalysisRequest,
  VisionProvider,
} from '../domain/product-analysis'

// 关键词 → 品类映射，命中标题即用；未命中回退到确定性池选。
const CATEGORY_KEYWORDS: ReadonlyArray<readonly [string, string]> = [
  ['窝', '宠物窝'],
  ['床', '宠物窝'],
  ['包', '出行携带'],
  ['背', '出行携带'],
  ['牵引', '出行携带'],
  ['喂', '喂养器具'],
  ['碗', '喂养器具'],
  ['饮水', '喂养器具'],
  ['爬架', '猫爬架'],
  ['磨爪', '玩具磨爪'],
  ['玩具', '玩具磨爪'],
]

const STYLES = ['北欧极简', '日式原木', 'ins 奶油', '科技极简', '户外机能', '侘寂']
const TIERS = ['大众', '中高端', '轻奢']
const AUDIENCES = ['都市养宠青年', '高端猫主', '多宠家庭', '精致养宠人群']
const MATERIALS = ['600D 牛津布', '实木', 'ABS', '亚麻', '羊羔绒', '陶瓷']
const PALETTES: ReadonlyArray<readonly string[]> = [
  ['#d8cfbe', '#6b7d72', '#2f3a33', '#e8e3d8'],
  ['#efe1cf', '#c98f6a', '#6b5442', '#f2ece0'],
  ['#dfe6ea', '#8898a6', '#33414d', '#eef1f3'],
  ['#e5e9e2', '#6b7d72', '#2f3a33', '#cdd6cc'],
  ['#f0e6d8', '#b58a6a', '#5a4635', '#efe9e0'],
]

function hashInt(text: string, salt: number): number {
  let h = salt >>> 0
  for (let i = 0; i < text.length; i += 1) {
    h = (h * 31 + text.charCodeAt(i)) >>> 0
  }
  return h
}

function pick<T>(pool: readonly T[], text: string, salt: number): T {
  return pool[hashInt(text, salt) % pool.length]
}

function inferCategory(title: string): string {
  for (const [keyword, category] of CATEGORY_KEYWORDS) {
    if (title.includes(keyword)) return category
  }
  return pick(['宠物窝', '出行携带', '喂养器具', '猫爬架', '玩具磨爪'], title, 7)
}

/**
 * 本地开发用的 mock 视觉解析 Provider。确定性输出(按标题散列)，不调用外部视觉模型。
 * 打通「产品图 → 9 维可筛选属性」链路,后续可无缝替换为真实视觉模型。
 */
export class MockVisionProvider implements VisionProvider {
  readonly provider = 'mock-vision'

  async analyze(request: VisionAnalysisRequest): Promise<ProductAnalysisResult> {
    const title = request.title || '产品'
    const category = inferCategory(title)
    const style = pick(STYLES, title, 11)
    const priceTier = pick(TIERS, title, 13)
    const audience = pick(AUDIENCES, title, 17)
    const material = pick(MATERIALS, title, 19)
    const palette = pick(PALETTES, title, 23)

    return {
      category,
      style,
      priceTier,
      audience,
      material,
      structure: `${style}造型 · 可拆洗软垫 · 结构稳定`,
      functionDesign: `${category}核心功能 · 透气防滑 · 易清洁`,
      sellingPoint: `面向${audience}的${priceTier}${category},兼顾${style}颜值与实用。`,
      colorPalette: [...palette],
      tags: [category, style, priceTier, material],
      model: 'mock-vision-v1',
    }
  }
}
