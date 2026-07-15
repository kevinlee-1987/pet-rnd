/**
 * AI 能力配置中心领域契约。多厂商官方接口接入 + 按能力绑定 provider+model。
 * LLM/视觉厂商:gemini/openai/claude/deepseek/qwen/doubao。3D 厂商:tripo/meshy/rodin/custom3d(后端暂 mock)。
 */

export type AiProviderId =
  | 'gemini' | 'openai' | 'claude' | 'deepseek' | 'qwen' | 'doubao' | 'local'
  | 'tripo' | 'meshy' | 'rodin' | 'custom3d'
export type AiProviderKind = 'llm' | 'three_d'
export type AiCapability = 'vision' | 'image' | 'three_d'
export type AiTestStatus = 'untested' | 'ok' | 'failed'

export interface ProviderCatalogEntry {
  id: AiProviderId
  kind: AiProviderKind
  label: string
  /** 申请密钥的官网页。 */
  applyUrl: string
  /** 默认官方端点(OpenAI 兼容家用 chat/completions 基址;原生家用于说明)。可被 config.baseUrl 覆盖。 */
  defaultBaseUrl: string
  /** 内置建议模型(拉取失败或未拉时的兜底清单)。 */
  models: string[]
  /** 是否支持图片多模态(视觉解析可用)。 */
  vision: boolean
  /** baseUrl 是否需要用户填(自建/兼容网关)。 */
  requiresBaseUrl: boolean
}

/** 六家 LLM/视觉 + 三家 3D + 自定义。顺序即页面展示顺序。 */
export const PROVIDER_CATALOG: readonly ProviderCatalogEntry[] = [
  {
    id: 'gemini', kind: 'llm', label: 'Gemini(Google)',
    applyUrl: 'https://aistudio.google.com/apikey',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    // gemini 2.x flash 已退役 → 默认用当前稳定的 3.5-flash;其余可用「拉取可用模型」按实际 key 补全。
    models: ['gemini-3.5-flash', 'gemini-3.1-flash-lite', 'gemini-3-pro-preview', 'gemini-3.5-pro'],
    vision: true, requiresBaseUrl: false,
  },
  {
    id: 'openai', kind: 'llm', label: 'GPT(OpenAI)',
    applyUrl: 'https://platform.openai.com/api-keys',
    defaultBaseUrl: 'https://api.openai.com/v1',
    models: ['gpt-4o', 'gpt-4o-mini', 'gpt-4.1', 'gpt-4.1-mini'],
    vision: true, requiresBaseUrl: false,
  },
  {
    id: 'claude', kind: 'llm', label: 'Claude(Anthropic)',
    applyUrl: 'https://console.anthropic.com/settings/keys',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    models: ['claude-sonnet-4-6', 'claude-opus-4-8', 'claude-haiku-4-5'],
    vision: true, requiresBaseUrl: false,
  },
  {
    id: 'deepseek', kind: 'llm', label: 'DeepSeek',
    applyUrl: 'https://platform.deepseek.com/api_keys',
    defaultBaseUrl: 'https://api.deepseek.com',
    models: ['deepseek-chat', 'deepseek-reasoner'],
    vision: false, requiresBaseUrl: false,
  },
  {
    id: 'qwen', kind: 'llm', label: '通义千问 Qwen-VL(阿里)',
    applyUrl: 'https://bailian.console.aliyun.com/?apiKey=1',
    defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    models: ['qwen-vl-max', 'qwen-vl-plus', 'qwen-vl-max-latest'],
    vision: true, requiresBaseUrl: false,
  },
  {
    id: 'doubao', kind: 'llm', label: '豆包 Doubao(字节·火山方舟)',
    applyUrl: 'https://console.volcengine.com/ark',
    defaultBaseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    models: ['doubao-1.5-vision-pro-32k', 'doubao-vision-pro-32k', 'doubao-vision-lite-32k'],
    vision: true, requiresBaseUrl: false,
  },
  {
    id: 'local', kind: 'llm', label: '本地模型(Ollama / LM Studio · OpenAI 兼容)',
    applyUrl: 'https://ollama.com/search?c=vision',
    defaultBaseUrl: 'http://localhost:11434/v1',
    // Ollama 上支持视觉的开源模型;实际以「拉取可用模型」为准。
    models: ['llama3.2-vision', 'qwen2.5vl:7b', 'llava:13b', 'minicpm-v', 'gemma3:12b'],
    vision: true, requiresBaseUrl: true,
  },
  {
    id: 'tripo', kind: 'three_d', label: 'Tripo 3D',
    applyUrl: 'https://platform.tripo3d.ai/api-keys',
    defaultBaseUrl: 'https://api.tripo3d.ai/v2/openapi',
    models: ['v2.5-20250123', 'v2.0-20240919'],
    vision: false, requiresBaseUrl: false,
  },
  {
    id: 'meshy', kind: 'three_d', label: 'Meshy 3D',
    applyUrl: 'https://www.meshy.ai/settings/api',
    defaultBaseUrl: 'https://api.meshy.ai/openapi/v2',
    models: ['meshy-5', 'meshy-4'],
    vision: false, requiresBaseUrl: false,
  },
  {
    id: 'rodin', kind: 'three_d', label: 'Rodin(Hyper3D)',
    applyUrl: 'https://hyper3d.ai/',
    defaultBaseUrl: 'https://hyperhuman.deemos.com/api/v2',
    models: ['rodin-v1.5', 'rodin-v1'],
    vision: false, requiresBaseUrl: false,
  },
  {
    id: 'custom3d', kind: 'three_d', label: '自定义 3D 服务',
    applyUrl: '',
    defaultBaseUrl: '',
    models: [],
    vision: false, requiresBaseUrl: true,
  },
]

export function catalogEntry(id: AiProviderId): ProviderCatalogEntry {
  const entry = PROVIDER_CATALOG.find((p) => p.id === id)
  if (!entry) throw new Error(`未知 provider:${id}`)
  return entry
}

export function isProviderId(v: unknown): v is AiProviderId {
  return typeof v === 'string' && PROVIDER_CATALOG.some((p) => p.id === v)
}

export const CAPABILITIES: readonly AiCapability[] = ['vision', 'image', 'three_d']
export const CAPABILITY_LABEL: Record<AiCapability, string> = {
  vision: '产品视觉解析(9 维)',
  image: '概念生图',
  three_d: '3D 视觉概念',
}
/** 每个能力可选的 provider 种类。 */
export function capabilityKind(capability: AiCapability): AiProviderKind {
  return capability === 'three_d' ? 'three_d' : 'llm'
}

// ---- 视图 / 输入 类型(不含明文 key)----

export interface ProviderConfigView {
  provider: AiProviderId
  kind: AiProviderKind
  label: string
  applyUrl: string
  vision: boolean
  requiresBaseUrl: boolean
  enabled: boolean
  configured: boolean
  apiKeyLast4: string | null
  baseUrl: string | null
  /** 可选模型 = 拉取到的 ∪ 内置(去重)。 */
  models: string[]
  fetchedCount: number
  lastTestStatus: AiTestStatus
  lastTestMessage: string | null
  lastTestedAt: string | null
}

export interface CapabilityBindingView {
  capability: AiCapability
  provider: AiProviderId | null
  model: string | null
}

export interface AiConfigView {
  providers: ProviderConfigView[]
  bindings: CapabilityBindingView[]
}

// ---- 仓储契约 ----

/** 含解密 key 的运行时视图(仅服务端/worker 内部)。 */
export interface ProviderSecret {
  provider: AiProviderId
  kind: AiProviderKind
  enabled: boolean
  apiKey: string | null
  baseUrl: string | null
}

export interface AiProviderRepository {
  getView(tenantId: string): Promise<AiConfigView>
  /** upsert 卡片字段。apiKey 传字符串则改;传 null 则清除;undefined 不动。 */
  upsertProvider(
    tenantId: string,
    provider: AiProviderId,
    patch: { enabled?: boolean; apiKey?: string | null; baseUrl?: string | null; fetchedModels?: string[] },
  ): Promise<ProviderConfigView>
  recordTest(
    tenantId: string,
    provider: AiProviderId,
    status: AiTestStatus,
    message: string | null,
  ): Promise<void>
  getSecret(tenantId: string, provider: AiProviderId): Promise<ProviderSecret | null>
  setBinding(tenantId: string, capability: AiCapability, provider: AiProviderId, model: string): Promise<void>
  clearBinding(tenantId: string, capability: AiCapability): Promise<void>
  /** worker 解析用:取能力绑定 + 该 provider 的 key(含解密)。 */
  resolveCapability(
    tenantId: string,
    capability: AiCapability,
  ): Promise<{ provider: AiProviderId; model: string; apiKey: string; baseUrl: string | null } | null>
}
