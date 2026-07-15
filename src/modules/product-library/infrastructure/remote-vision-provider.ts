import type {
  ProductAnalysisResult,
  VisionAnalysisRequest,
  VisionProvider,
} from '../domain/product-analysis'

export interface RemoteVisionConfig {
  baseUrl: string
  apiKey: string
  model: string
}

const SYSTEM_PROMPT =
  '你是宠物用品的资料/视觉解析助手。根据产品标题、描述' +
  '（有图片时也参考图片）,推断结构化属性。' +
  '只输出一个 JSON 对象,不要任何解释。字段:' +
  'category(品类,中文),style(风格,中文),' +
  'priceTier(价格档,取值:大众|中高端|轻奢),' +
  'audience(目标人群,中文),material(主材质,中文),' +
  'structure(结构设计,一句话),functionDesign(功能设计,一句话),' +
  'sellingPoint(卖点,一句话),' +
  'colorPalette(3-4 个十六进制配色如 "#e8e3d8"),tags(3-6 个中文标签数组)。'

/** 把模型返回的任意 JSON 归一为 ProductAnalysisResult(缺字段给安全默认)。纯函数,可测。 */
export function coerceAnalysis(raw: unknown, model: string): ProductAnalysisResult {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const str = (v: unknown, d = '') => (typeof v === 'string' && v.trim() ? v.trim() : d)
  const arr = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x)).filter(Boolean) : [])
  // 接受 hex(#RRGGBB / #RGB)或 CSS 颜色英文名(模型常返回 "Yellow" 而非 hex)。
  const hexes = arr(o.colorPalette)
    .map((c) => c.trim())
    .map((c) => {
      if (/^#?[0-9a-fA-F]{6}$/.test(c) || /^#?[0-9a-fA-F]{3}$/.test(c)) return c.startsWith('#') ? c : `#${c}`
      if (/^[a-z][a-z ]{1,18}$/i.test(c)) return c.toLowerCase()
      return ''
    })
    .filter(Boolean)
    .slice(0, 5)
  const category = str(o.category, '未分类')
  return {
    category,
    style: str(o.style, '未标注'),
    priceTier: str(o.priceTier, '中高端'),
    audience: str(o.audience, '通用'),
    material: str(o.material, '未标注'),
    structure: str(o.structure),
    functionDesign: str(o.functionDesign),
    sellingPoint: str(o.sellingPoint),
    colorPalette: hexes.length > 0 ? hexes : ['#e8e3d8', '#8a9a8f'],
    tags: arr(o.tags).length > 0 ? arr(o.tags) : [category],
    model,
  }
}

function parseJsonLoose(content: string): unknown {
  try {
    return JSON.parse(content)
  } catch {
    // 容错:从围栏/多余文本中抠出第一个 JSON 对象。
    const match = content.match(/\{[\s\S]*\}/)
    if (match) {
      try {
        return JSON.parse(match[0])
      } catch {
        /* fall through */
      }
    }
    return {}
  }
}

/**
 * 真实视觉/LLM 解析 Provider(OpenAI 兼容 chat/completions)。
 * 覆盖 Qwen-VL(DashScope compatible-mode)、GPT-4o 等;有图片 URL 时按 vision 多模态传入。
 * 由 env 配置(见 createVisionProvider),未配置时不会被使用。
 */
export class RemoteVisionProvider implements VisionProvider {
  readonly provider = 'remote-vision'

  constructor(private readonly config: RemoteVisionConfig) {}

  async analyze(request: VisionAnalysisRequest): Promise<ProductAnalysisResult> {
    const textParts = [`标题:${request.title}`, request.description ? `描述:${request.description}` : '']
      .filter(Boolean)
      .join('\n')

    const userContent: unknown =
      request.imageUrls && request.imageUrls.length > 0
        ? [
            { type: 'text', text: textParts },
            ...request.imageUrls.slice(0, 3).map((url) => ({ type: 'image_url', image_url: { url } })),
          ]
        : textParts

    const response = await fetch(`${this.config.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify({
        model: this.config.model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userContent },
        ],
        temperature: 0.2,
        response_format: { type: 'json_object' },
      }),
    })

    if (!response.ok) {
      const text = await response.text().catch(() => '')
      throw new Error(`视觉模型调用失败(${response.status}):${text.slice(0, 200)}`)
    }

    const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> }
    const content = payload.choices?.[0]?.message?.content ?? '{}'
    return coerceAnalysis(parseJsonLoose(content), this.config.model)
  }
}
