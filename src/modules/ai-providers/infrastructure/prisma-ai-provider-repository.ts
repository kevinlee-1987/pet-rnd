import type { PrismaClient, AiProviderConfig as Row } from '@prisma/client'
import { decryptSecret, encryptSecret, last4 } from '@/infrastructure/crypto/secret-cipher'
import {
  PROVIDER_CATALOG,
  CAPABILITIES,
  catalogEntry,
  type AiCapability,
  type AiConfigView,
  type AiProviderId,
  type AiProviderRepository,
  type AiTestStatus,
  type CapabilityBindingView,
  type ProviderConfigView,
  type ProviderSecret,
} from '../domain/ai-provider'

function mergedModels(provider: AiProviderId, fetched: string[]): string[] {
  // 目录里的精选模型排前面(默认可用),拉取到的其余在后,去重。
  return [...new Set([...catalogEntry(provider).models, ...fetched])]
}

function toView(provider: AiProviderId, row: Row | undefined): ProviderConfigView {
  const cat = catalogEntry(provider)
  const fetched = row?.fetchedModels ?? []
  return {
    provider,
    kind: cat.kind,
    label: cat.label,
    applyUrl: cat.applyUrl,
    vision: cat.vision,
    requiresBaseUrl: cat.requiresBaseUrl,
    enabled: row?.enabled ?? false,
    // 需自填端点的本地/自定义 provider:填了 baseUrl 即算已配置(本地无需 key)。
    configured: Boolean(row?.apiKeyCipher) || (cat.requiresBaseUrl && Boolean(row?.baseUrl)),
    apiKeyLast4: row?.apiKeyLast4 ?? null,
    baseUrl: row?.baseUrl ?? null,
    models: mergedModels(provider, fetched),
    fetchedCount: fetched.length,
    lastTestStatus: row?.lastTestStatus ?? 'untested',
    lastTestMessage: row?.lastTestMessage ?? null,
    lastTestedAt: row?.lastTestedAt?.toISOString() ?? null,
  }
}

export class PrismaAiProviderRepository implements AiProviderRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getView(tenantId: string): Promise<AiConfigView> {
    const [rows, bindings] = await Promise.all([
      this.prisma.aiProviderConfig.findMany({ where: { tenantId } }),
      this.prisma.aiCapabilityBinding.findMany({ where: { tenantId } }),
    ])
    const byId = new Map(rows.map((r) => [r.provider as AiProviderId, r]))
    const providers = PROVIDER_CATALOG.map((c) => toView(c.id, byId.get(c.id)))
    const bindingViews: CapabilityBindingView[] = CAPABILITIES.map((capability) => {
      const b = bindings.find((x) => x.capability === capability)
      return { capability, provider: (b?.provider as AiProviderId) ?? null, model: b?.model ?? null }
    })
    return { providers, bindings: bindingViews }
  }

  async upsertProvider(
    tenantId: string,
    provider: AiProviderId,
    patch: { enabled?: boolean; apiKey?: string | null; baseUrl?: string | null; fetchedModels?: string[] },
  ): Promise<ProviderConfigView> {
    const cat = catalogEntry(provider)
    const keyData =
      patch.apiKey === undefined
        ? {}
        : patch.apiKey === null || patch.apiKey.trim() === ''
          ? { apiKeyCipher: null, apiKeyLast4: null }
          : { apiKeyCipher: encryptSecret(patch.apiKey.trim()), apiKeyLast4: last4(patch.apiKey.trim()) }
    // key 变动使旧连通结论作废。
    const testReset = patch.apiKey !== undefined ? { lastTestStatus: 'untested' as AiTestStatus, lastTestMessage: null, lastTestedAt: null } : {}

    const data = {
      enabled: patch.enabled,
      baseUrl: patch.baseUrl === undefined ? undefined : patch.baseUrl,
      fetchedModels: patch.fetchedModels,
      ...keyData,
      ...testReset,
    }
    const row = await this.prisma.aiProviderConfig.upsert({
      where: { tenantId_provider: { tenantId, provider } },
      create: {
        tenantId,
        provider,
        kind: cat.kind,
        enabled: patch.enabled ?? false,
        baseUrl: patch.baseUrl ?? null,
        fetchedModels: patch.fetchedModels ?? [],
        ...keyData,
      },
      update: data,
    })
    return toView(provider, row)
  }

  async recordTest(
    tenantId: string,
    provider: AiProviderId,
    status: AiTestStatus,
    message: string | null,
  ): Promise<void> {
    const cat = catalogEntry(provider)
    await this.prisma.aiProviderConfig.upsert({
      where: { tenantId_provider: { tenantId, provider } },
      create: { tenantId, provider, kind: cat.kind, lastTestStatus: status, lastTestMessage: message, lastTestedAt: new Date() },
      update: { lastTestStatus: status, lastTestMessage: message, lastTestedAt: new Date() },
    })
  }

  async getSecret(tenantId: string, provider: AiProviderId): Promise<ProviderSecret | null> {
    const row = await this.prisma.aiProviderConfig.findUnique({
      where: { tenantId_provider: { tenantId, provider } },
    })
    if (!row) return null
    return {
      provider,
      kind: row.kind,
      enabled: row.enabled,
      apiKey: row.apiKeyCipher ? decryptSecret(row.apiKeyCipher) : null,
      baseUrl: row.baseUrl,
    }
  }

  async setBinding(tenantId: string, capability: AiCapability, provider: AiProviderId, model: string): Promise<void> {
    await this.prisma.aiCapabilityBinding.upsert({
      where: { tenantId_capability: { tenantId, capability } },
      create: { tenantId, capability, provider, model },
      update: { provider, model },
    })
  }

  async clearBinding(tenantId: string, capability: AiCapability): Promise<void> {
    await this.prisma.aiCapabilityBinding.deleteMany({ where: { tenantId, capability } })
  }

  async resolveCapability(
    tenantId: string,
    capability: AiCapability,
  ): Promise<{ provider: AiProviderId; model: string; apiKey: string; baseUrl: string | null } | null> {
    const binding = await this.prisma.aiCapabilityBinding.findUnique({
      where: { tenantId_capability: { tenantId, capability } },
    })
    if (!binding) return null
    const row = await this.prisma.aiProviderConfig.findUnique({
      where: { tenantId_provider: { tenantId, provider: binding.provider } },
    })
    if (!row || !row.enabled) return null
    // 本地/自定义(requiresBaseUrl)无 key 也可解析,只要有端点;其余必须有 key。
    const cat = catalogEntry(binding.provider as AiProviderId)
    if (!row.apiKeyCipher && !(cat.requiresBaseUrl && row.baseUrl)) return null
    return {
      provider: binding.provider as AiProviderId,
      model: binding.model,
      apiKey: row.apiKeyCipher ? decryptSecret(row.apiKeyCipher) : '',
      baseUrl: row.baseUrl,
    }
  }
}
