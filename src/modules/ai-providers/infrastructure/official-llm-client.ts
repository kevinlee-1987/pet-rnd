/**
 * 多厂商官方接口客户端(移植自 ec-kevinai/llm.ts,适配 pet-rnd 视觉解析)。
 * OpenAI 兼容家(openai/deepseek/qwen/doubao)走 /chat/completions;
 * Claude 走原生 /v1/messages;Gemini 走原生 :generateContent。
 * 三个能力:testKey(ping)、listModels(官方 /models)、analyzeVision(→9 维 ProductAnalysisResult)。
 */
import type {
  ProductAnalysisResult,
  VisionAnalysisRequest,
} from '@/modules/product-library/domain/product-analysis'
import { coerceAnalysis } from '@/modules/product-library/infrastructure/remote-vision-provider'
import { catalogEntry, type AiProviderId } from '../domain/ai-provider'

const TIMEOUT_MS = 60_000

const VISION_SYSTEM =
  '你是宠物用品视觉解析助手。仔细看产品图片(有图时以图为主,标题/描述为辅),推断结构化属性。' +
  '只输出一个 JSON 对象,不要任何解释、不要代码围栏。字段:' +
  'category(品类,从这些里选最贴切的一个:项圈牵引/出行箱包/窝垫/家具围栏/玩具/喂养器具/服饰/配件铭牌/其他),' +
  'style(风格,中文一词),priceTier(价格档,取值:大众|中高端|轻奢),' +
  'audience(目标人群,中文),material(主材质,中文),structure(结构设计,一句话),' +
  'functionDesign(功能设计,一句话),sellingPoint(卖点,一句话),' +
  'colorPalette(3-4 个从图片主色提取的十六进制色值,必须是 "#RRGGBB" 格式,不要用颜色英文名),' +
  'tags(3-6 个中文标签数组)。'

export interface ProviderRuntime {
  provider: AiProviderId
  model: string
  apiKey: string
  baseUrl?: string | null
}

function baseUrlOf(rt: ProviderRuntime): string {
  return (rt.baseUrl?.trim() || catalogEntry(rt.provider).defaultBaseUrl).replace(/\/$/, '')
}

function isOpenAICompatible(provider: AiProviderId): boolean {
  return provider === 'openai' || provider === 'deepseek' || provider === 'qwen' || provider === 'doubao' || provider === 'local'
}

function timeout(): AbortSignal {
  return AbortSignal.timeout(TIMEOUT_MS)
}

function parseJsonLoose(content: string): unknown {
  try {
    return JSON.parse(content)
  } catch {
    const m = content.match(/\{[\s\S]*\}/)
    if (m) {
      try {
        return JSON.parse(m[0])
      } catch {
        /* ignore */
      }
    }
    return {}
  }
}

// ---------- 视觉解析文本负载 ----------

function visionText(request: VisionAnalysisRequest): string {
  return [`标题:${request.title}`, request.description ? `描述:${request.description}` : '']
    .filter(Boolean)
    .join('\n')
}

// ---------- 图片抓取为 data URI(喂给视觉模型)----------

async function fetchImageDataUri(url: string): Promise<string | undefined> {
  try {
    // Shopify CDN 支持 width 参数,缩到 768 省带宽/加速本地推理。
    const sized = url.includes('cdn.shopify.com')
      ? url.includes('?') ? `${url}&width=768` : `${url}?width=768`
      : url
    const r = await fetch(sized, { signal: AbortSignal.timeout(15000), redirect: 'follow' })
    if (!r.ok) return undefined
    const type = r.headers.get('content-type') || 'image/jpeg'
    if (!type.startsWith('image/')) return undefined
    const buf = Buffer.from(await r.arrayBuffer())
    if (buf.length === 0 || buf.length > 6_000_000) return undefined
    return `data:${type};base64,${buf.toString('base64')}`
  } catch {
    return undefined
  }
}

// ---------- OpenAI 兼容(支持多模态图片输入)----------

async function openAICompatChat(rt: ProviderRuntime, system: string, user: string, json: boolean, imageDataUri?: string): Promise<string> {
  const userContent: unknown = imageDataUri
    ? [{ type: 'text', text: user }, { type: 'image_url', image_url: { url: imageDataUri } }]
    : user
  const res = await fetch(`${baseUrlOf(rt)}/chat/completions`, {
    method: 'POST',
    // 本地(Ollama/LM Studio)通常不校验 key,给个占位即可。
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${rt.apiKey || 'local'}` },
    body: JSON.stringify({
      model: rt.model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: userContent },
      ],
      temperature: 0.2,
      // 部分模型(如 Qwen3 系)预算太小会只思考不出正文 → 给足 2048。
      max_tokens: 2048,
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    }),
    signal: timeout(),
  })
  if (!res.ok) throw new Error(`${rt.provider} ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`)
  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> }
  return data.choices?.[0]?.message?.content ?? ''
}

// ---------- Gemini(原生 generateContent)----------

async function geminiGenerate(rt: ProviderRuntime, system: string, user: string, json: boolean): Promise<string> {
  const res = await fetch(`${baseUrlOf(rt)}/models/${rt.model}:generateContent?key=${rt.apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ parts: [{ text: user }] }],
      generationConfig: { maxOutputTokens: 1024, ...(json ? { responseMimeType: 'application/json' } : {}) },
    }),
    signal: timeout(),
  })
  if (!res.ok) throw new Error(`gemini ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`)
  const data = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }
  return (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('')
}

// ---------- Claude(原生 messages)----------

async function claudeMessages(rt: ProviderRuntime, system: string, user: string): Promise<string> {
  const res = await fetch(`${baseUrlOf(rt)}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': rt.apiKey, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: rt.model,
      max_tokens: 1024,
      system,
      messages: [{ role: 'user', content: user }],
    }),
    signal: timeout(),
  })
  if (!res.ok) throw new Error(`claude ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`)
  const data = (await res.json()) as { content?: Array<{ type: string; text?: string }> }
  return (data.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join('\n').trim()
}

async function dispatchChat(rt: ProviderRuntime, system: string, user: string, json: boolean): Promise<string> {
  if (rt.provider === 'gemini') return geminiGenerate(rt, system, user, json)
  if (rt.provider === 'claude') {
    // Claude 无 response_format,靠 prompt 要求 JSON。
    return claudeMessages(rt, system, json ? `${user}\n\n只输出 JSON 对象。` : user)
  }
  if (isOpenAICompatible(rt.provider)) return openAICompatChat(rt, system, user, json)
  throw new Error(`${rt.provider} 不支持文本/视觉解析`)
}

/** 用产品图 + 标题/描述做 9 维视觉解析,归一为 ProductAnalysisResult。
 *  OpenAI 兼容(含本地 Ollama)且有图时走多模态,把首图 base64 喂给视觉模型;否则退回纯文本。 */
export async function analyzeVision(rt: ProviderRuntime, request: VisionAnalysisRequest): Promise<ProductAnalysisResult> {
  const user = visionText(request)
  const firstImage = request.imageUrls?.[0]
  let content: string
  if (firstImage && isOpenAICompatible(rt.provider)) {
    const dataUri = await fetchImageDataUri(firstImage)
    content = await openAICompatChat(rt, VISION_SYSTEM, user, true, dataUri)
  } else {
    content = await dispatchChat(rt, VISION_SYSTEM, user, true)
  }
  return coerceAnalysis(parseJsonLoose(content), `${rt.provider}:${rt.model}`)
}

// ---------- 文生图（概念生图能力）----------

export interface GeneratedImageBytes {
  base64: string
  mimeType: string
}

/**
 * 文生图：给提示词，返回一张图片字节（base64）。
 * OpenAI 走 /images/generations（b64_json）；Gemini 走 :generateContent 的 inline image。
 * 其余厂商暂不支持生图（豆包/Qwen 生图端点各异，需另接）。
 */
export async function generateImage(rt: ProviderRuntime, prompt: string): Promise<GeneratedImageBytes> {
  if (rt.provider === 'openai') {
    const res = await fetch(`${baseUrlOf(rt)}/images/generations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${rt.apiKey}` },
      body: JSON.stringify({ model: rt.model, prompt, n: 1, size: '1024x1024', response_format: 'b64_json' }),
      signal: timeout(),
    })
    if (!res.ok) throw new Error(`openai 生图 ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`)
    const data = (await res.json()) as { data?: Array<{ b64_json?: string }> }
    const b64 = data.data?.[0]?.b64_json
    if (!b64) throw new Error('openai 生图返回空')
    return { base64: b64, mimeType: 'image/png' }
  }

  if (rt.provider === 'gemini') {
    const res = await fetch(`${baseUrlOf(rt)}/models/${rt.model}:generateContent?key=${rt.apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseModalities: ['IMAGE'] },
      }),
      signal: timeout(),
    })
    if (!res.ok) throw new Error(`gemini 生图 ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`)
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> } }>
    }
    for (const part of data.candidates?.[0]?.content?.parts ?? []) {
      if (part.inlineData?.data) {
        return { base64: part.inlineData.data, mimeType: part.inlineData.mimeType || 'image/png' }
      }
    }
    throw new Error('gemini 生图返回无图片数据')
  }

  throw new Error(`${rt.provider} 暂不支持文生图（当前支持 openai / gemini）`)
}

/** 连通性测试:ping 一次,返回 {ok, latencyMs?, error?}。 */
export async function testKey(rt: ProviderRuntime): Promise<{ ok: boolean; latencyMs?: number; error?: string }> {
  const t = Date.now()
  try {
    await dispatchChat(rt, '只回复一个词:ok', 'ping', false)
    return { ok: true, latencyMs: Date.now() - t }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

// ---------- 拉取可用模型(官方 /models)----------

// 排除非对话/非视觉的杂项模型(嵌入/语音/视频/生图/专用 agent 等),让下拉只留可用的对话模型。
const NON_TEXT_RE = /whisper|tts|audio|speech|embedding|moderation|realtime|transcrib|rerank|guard|veo|video|codex-mini|computer-use|aqa|antigravity|deep-research|learnlm|imagen|image-generation|nano-banana|gemma|-live|-thinking-|robotics|-tuning|dialog|\bnativeaudio\b|-image\b|dall-?e/i

/** 用 key 从各厂商官方接口拉可用模型 ID 列表(best-effort,剔除非文本类)。 */
export async function listModels(provider: AiProviderId, apiKey: string, baseUrl?: string | null): Promise<string[]> {
  if (!apiKey && provider !== 'local') throw new Error('缺 API Key')
  const base = (baseUrl?.trim() || catalogEntry(provider).defaultBaseUrl).replace(/\/$/, '')
  const signal = timeout()
  let ids: string[] = []

  if (provider === 'openai' || provider === 'deepseek' || provider === 'qwen' || provider === 'doubao' || provider === 'local') {
    const r = await fetch(`${base}/models`, { headers: { Authorization: `Bearer ${apiKey || 'local'}` }, signal })
    if (!r.ok) throw new Error(`${provider} ${r.status}: ${(await r.text().catch(() => '')).slice(0, 150)}`)
    ids = (((await r.json()) as { data?: { id?: string }[] }).data ?? []).map((m) => String(m.id ?? '')).filter(Boolean)
  } else if (provider === 'claude') {
    const r = await fetch(`${base}/models`, {
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      signal,
    })
    if (!r.ok) throw new Error(`claude ${r.status}: ${(await r.text().catch(() => '')).slice(0, 150)}`)
    ids = (((await r.json()) as { data?: { id?: string }[] }).data ?? []).map((m) => String(m.id ?? '')).filter(Boolean)
  } else if (provider === 'gemini') {
    const r = await fetch(`${base}/models?pageSize=1000&key=${apiKey}`, { signal })
    if (!r.ok) throw new Error(`gemini ${r.status}: ${(await r.text().catch(() => '')).slice(0, 150)}`)
    const data = (await r.json()) as { models?: { name?: string }[] }
    ids = (data.models ?? []).map((m) => String(m.name ?? '').replace(/^models\//, '')).filter(Boolean)
  } else {
    throw new Error(`${provider} 暂不支持拉取模型清单`)
  }

  return [...new Set(ids)].filter((id) => !NON_TEXT_RE.test(id)).sort()
}
