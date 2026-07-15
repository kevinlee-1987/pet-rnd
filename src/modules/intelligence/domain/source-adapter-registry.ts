import type { BrandSourceAdapter } from './source-adapter'

export class SourceAdapterRegistry {
  private readonly adapters = new Map<string, BrandSourceAdapter>()

  register(adapter: BrandSourceAdapter): void {
    this.adapters.set(adapter.type, adapter)
  }

  get(type: string): BrandSourceAdapter {
    const adapter = this.adapters.get(type)
    if (!adapter) throw new Error(`未注册来源适配器：${type}`)
    return adapter
  }
}

export function sourceAdapterTypeFromPolicy(policy: unknown, fallback = 'http-product-page'): string {
  if (!policy || typeof policy !== 'object') return fallback
  const adapterType = (policy as { adapterType?: unknown }).adapterType
  return typeof adapterType === 'string' && adapterType.trim() ? adapterType : fallback
}
