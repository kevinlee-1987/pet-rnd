import type { AuditSink } from '@/infrastructure/audit/audit-event'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import {
  CAPABILITIES,
  capabilityKind,
  catalogEntry,
  isProviderId,
  type AiCapability,
  type AiConfigView,
  type AiProviderRepository,
  type ProviderConfigView,
} from '../domain/ai-provider'
import { listModels, testKey } from '../infrastructure/official-llm-client'
import { test3DConnectivity } from '../infrastructure/three-d-client'

function isCapability(v: unknown): v is AiCapability {
  return typeof v === 'string' && (CAPABILITIES as readonly string[]).includes(v)
}

export interface ProviderPatchInput {
  enabled?: unknown
  apiKey?: unknown
  clearKey?: unknown
  baseUrl?: unknown
}

export interface BindingInput {
  capability: unknown
  provider: unknown
  model: unknown
}

/**
 * AI 能力配置中心应用服务。属租户管理能力(tenant.manage,仅 OWNER/ADMIN)。
 * key 加密委托仓储;测试/拉模型用各厂商官方接口;写操作落审计(不含 key)。
 */
export class AiConfigService {
  constructor(
    private readonly repo: AiProviderRepository,
    private readonly auditSink: AuditSink,
  ) {}

  async getView(context: AuthContext): Promise<AiConfigView> {
    assertAuthorized(context, 'tenant.manage')
    return this.repo.getView(context.tenantId)
  }

  async patchProvider(context: AuthContext, providerRaw: string, input: ProviderPatchInput): Promise<ProviderConfigView> {
    assertAuthorized(context, 'tenant.manage')
    if (!isProviderId(providerRaw)) throw new Error('非法 provider')
    const patch: { enabled?: boolean; apiKey?: string | null; baseUrl?: string | null } = {}
    if (typeof input.enabled === 'boolean') patch.enabled = input.enabled
    if (input.clearKey === true) patch.apiKey = null
    else if (typeof input.apiKey === 'string' && input.apiKey.trim()) patch.apiKey = input.apiKey.trim()
    if (typeof input.baseUrl === 'string') patch.baseUrl = input.baseUrl.trim() || null

    const updated = await this.repo.upsertProvider(context.tenantId, providerRaw, patch)
    const action = patch.apiKey === null ? 'ai-provider.clear-key' : patch.apiKey ? 'ai-provider.save-key' : 'ai-provider.update'
    await this.audit(context, action, providerRaw, { enabled: updated.enabled })
    return updated
  }

  /** 连通测试:优先用请求里临时 key,否则用库里已存的。写回 lastTest*。 */
  async testProvider(context: AuthContext, providerRaw: string, tempKey?: unknown): Promise<{ ok: boolean; message: string }> {
    assertAuthorized(context, 'tenant.manage')
    if (!isProviderId(providerRaw)) throw new Error('非法 provider')
    const cat = catalogEntry(providerRaw)

    let apiKey = typeof tempKey === 'string' && tempKey.trim() && !tempKey.includes('••') ? tempKey.trim() : ''
    let baseUrl: string | null = null
    if (!apiKey) {
      const secret = await this.repo.getSecret(context.tenantId, providerRaw)
      apiKey = secret?.apiKey ?? ''
      baseUrl = secret?.baseUrl ?? null
    }
    // 本地/自定义(requiresBaseUrl)无需 key,只要有端点即可测。
    if (!apiKey && !cat.requiresBaseUrl) return { ok: false, message: '尚未填入 API Key' }
    if (cat.requiresBaseUrl && !baseUrl) return { ok: false, message: '请先填写并保存端点地址(baseUrl)' }

    const model = cat.models[0] ?? ''
    // 3D 厂商走各自的余额/账户端点探活；LLM/视觉厂商 ping 一次对话。
    const result =
      cat.kind === 'three_d'
        ? await test3DConnectivity({ provider: providerRaw, model, apiKey, baseUrl })
        : await testKey({ provider: providerRaw, model, apiKey, baseUrl })
    const message = result.ok ? `连通正常(${result.latencyMs}ms)` : (result.error ?? '连通失败').slice(0, 300)
    await this.repo.recordTest(context.tenantId, providerRaw, result.ok ? 'ok' : 'failed', message)
    await this.audit(context, 'ai-provider.test', providerRaw, { ok: result.ok })
    return { ok: result.ok, message }
  }

  /** 用 key 拉取该 provider 官方可用模型,存入 fetchedModels 并返回最新视图。 */
  async pullModels(context: AuthContext, providerRaw: string, tempKey?: unknown): Promise<ProviderConfigView> {
    assertAuthorized(context, 'tenant.manage')
    if (!isProviderId(providerRaw)) throw new Error('非法 provider')

    const cat = catalogEntry(providerRaw)
    let apiKey = typeof tempKey === 'string' && tempKey.trim() && !tempKey.includes('••') ? tempKey.trim() : ''
    let baseUrl: string | null = null
    if (!apiKey) {
      const secret = await this.repo.getSecret(context.tenantId, providerRaw)
      apiKey = secret?.apiKey ?? ''
      baseUrl = secret?.baseUrl ?? null
    }
    if (!apiKey && !cat.requiresBaseUrl) throw new Error('尚未填入 API Key')
    if (cat.requiresBaseUrl && !baseUrl) throw new Error('请先填写并保存端点地址(baseUrl)')

    const models = await listModels(providerRaw, apiKey, baseUrl)
    const updated = await this.repo.upsertProvider(context.tenantId, providerRaw, { fetchedModels: models })
    await this.audit(context, 'ai-provider.pull-models', providerRaw, { count: models.length })
    return updated
  }

  /** 保存能力绑定(视觉解析/概念生图/3D → provider+model)。空 provider/model 视为清除。 */
  async saveBindings(context: AuthContext, bindings: unknown): Promise<AiConfigView> {
    assertAuthorized(context, 'tenant.manage')
    if (!Array.isArray(bindings)) throw new Error('bindings 必须是数组')
    for (const raw of bindings as BindingInput[]) {
      if (!isCapability(raw.capability)) throw new Error('非法能力项')
      const capability = raw.capability
      if (!raw.provider || !raw.model) {
        await this.repo.clearBinding(context.tenantId, capability)
        continue
      }
      if (!isProviderId(raw.provider) || typeof raw.model !== 'string') throw new Error('非法 provider/model')
      if (catalogEntry(raw.provider).kind !== capabilityKind(capability)) {
        throw new Error(`能力「${capability}」不能绑定该类 provider`)
      }
      await this.repo.setBinding(context.tenantId, capability, raw.provider, raw.model)
    }
    await this.audit(context, 'ai-binding.save', 'bindings', {})
    return this.repo.getView(context.tenantId)
  }

  private async audit(
    context: AuthContext,
    action: string,
    entityId: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.auditSink.record(
      auditEventFromContext(context, { action, entityType: 'AiProviderConfig', entityId, metadata }),
    )
  }
}
