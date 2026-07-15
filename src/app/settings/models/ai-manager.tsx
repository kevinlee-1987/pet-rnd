'use client'

import { useState } from 'react'
import {
  CAPABILITIES,
  CAPABILITY_LABEL,
  capabilityKind,
  type AiCapability,
  type AiConfigView,
  type AiProviderId,
  type CapabilityBindingView,
  type ProviderConfigView,
} from '@/modules/ai-providers/domain/ai-provider'

interface ApiEnvelope<T> {
  ok: boolean
  data?: T
  error?: { message: string }
}

async function call<T>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const payload = (await res.json()) as ApiEnvelope<T>
  if (!res.ok || !payload.ok) throw new Error(payload.error?.message ?? '请求失败')
  return payload.data as T
}

function Switch({ on, onClick, disabled }: { on: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onClick}
      disabled={disabled}
      className={
        'relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full transition disabled:opacity-50 ' +
        (on ? 'bg-brand' : 'bg-line-strong')
      }
    >
      <span className={'inline-block h-[18px] w-[18px] rounded-full bg-white shadow-card transition ' + (on ? 'translate-x-[18px]' : 'translate-x-[2px]')} />
    </button>
  )
}

export function AiManager({ initial }: { initial: AiConfigView }) {
  const [view, setView] = useState<AiConfigView>(initial)
  const [keyInputs, setKeyInputs] = useState<Record<string, string>>({})
  const [baseUrlInputs, setBaseUrlInputs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<Record<string, string>>({}) // provider → 当前进行的操作文案
  const [bindings, setBindings] = useState<CapabilityBindingView[]>(initial.bindings)
  const [savingBindings, setSavingBindings] = useState(false)
  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null)

  const llmProviders = view.providers.filter((p) => p.kind === 'llm')
  const threeDProviders = view.providers.filter((p) => p.kind === 'three_d')

  function flash(text: string, bad = false) {
    setToast({ text, bad })
    setTimeout(() => setToast(null), 3400)
  }
  function patchProviderInView(config: ProviderConfigView) {
    setView((v) => ({ ...v, providers: v.providers.map((p) => (p.provider === config.provider ? config : p)) }))
  }
  function setBusyFor(provider: string, label: string | null) {
    setBusy((b) => {
      const next = { ...b }
      if (label) next[provider] = label
      else delete next[provider]
      return next
    })
  }

  async function saveKey(p: ProviderConfigView) {
    const key = keyInputs[p.provider]?.trim()
    const baseUrl = baseUrlInputs[p.provider]?.trim()
    // 需自填端点的 provider(本地/自定义):有端点即可,不强制 key;其余必须有 key。
    if (p.requiresBaseUrl) {
      if (!baseUrl && !p.baseUrl) { flash('先填端点地址(baseUrl)', true); return }
    } else if (!key) {
      flash('先粘贴 API Key', true); return
    }
    setBusyFor(p.provider, 'saving')
    try {
      const body: Record<string, unknown> = { enabled: true }
      if (key) body.apiKey = key
      if (baseUrl) body.baseUrl = baseUrl
      const { config } = await call<{ config: ProviderConfigView }>(`/api/settings/ai/providers/${p.provider}`, 'PATCH', body)
      patchProviderInView(config)
      setKeyInputs((m) => ({ ...m, [p.provider]: '' }))
      flash(`已保存并启用 ${p.label}`)
    } catch (e) {
      flash(e instanceof Error ? e.message : '保存失败', true)
    } finally {
      setBusyFor(p.provider, null)
    }
  }

  async function clearKey(p: ProviderConfigView) {
    setBusyFor(p.provider, 'clearing')
    try {
      const { config } = await call<{ config: ProviderConfigView }>(`/api/settings/ai/providers/${p.provider}`, 'PATCH', { clearKey: true, enabled: false })
      patchProviderInView(config)
      flash(`已清除 ${p.label} 的密钥`)
    } catch (e) {
      flash(e instanceof Error ? e.message : '清除失败', true)
    } finally {
      setBusyFor(p.provider, null)
    }
  }

  async function toggle(p: ProviderConfigView) {
    setBusyFor(p.provider, 'toggling')
    try {
      const { config } = await call<{ config: ProviderConfigView }>(`/api/settings/ai/providers/${p.provider}`, 'PATCH', { enabled: !p.enabled })
      patchProviderInView(config)
    } catch (e) {
      flash(e instanceof Error ? e.message : '操作失败', true)
    } finally {
      setBusyFor(p.provider, null)
    }
  }

  async function test(p: ProviderConfigView) {
    setBusyFor(p.provider, 'testing')
    try {
      const r = await call<{ ok: boolean; message: string }>(`/api/settings/ai/providers/${p.provider}/test`, 'POST', { key: keyInputs[p.provider] })
      // 刷新该卡的 lastTest*
      const fresh = await call<AiConfigView>('/api/settings/ai', 'GET')
      const updated = fresh.providers.find((x) => x.provider === p.provider)
      if (updated) patchProviderInView(updated)
      flash(r.message, !r.ok)
    } catch (e) {
      flash(e instanceof Error ? e.message : '测试失败', true)
    } finally {
      setBusyFor(p.provider, null)
    }
  }

  async function pull(p: ProviderConfigView) {
    setBusyFor(p.provider, 'pulling')
    try {
      const { config } = await call<{ config: ProviderConfigView }>(`/api/settings/ai/providers/${p.provider}/models`, 'POST', { key: keyInputs[p.provider] })
      patchProviderInView(config)
      flash(`拉到 ${config.fetchedCount} 个可用模型`)
    } catch (e) {
      flash(e instanceof Error ? e.message : '拉取失败', true)
    } finally {
      setBusyFor(p.provider, null)
    }
  }

  function setBinding(capability: AiCapability, provider: AiProviderId | null, model: string | null) {
    setBindings((list) => list.map((b) => (b.capability === capability ? { ...b, provider, model } : b)))
  }

  async function saveBindings() {
    setSavingBindings(true)
    try {
      const view2 = await call<AiConfigView>('/api/settings/ai/bindings', 'PUT', { bindings })
      setView(view2)
      setBindings(view2.bindings)
      flash('能力绑定已保存')
    } catch (e) {
      flash(e instanceof Error ? e.message : '保存失败', true)
    } finally {
      setSavingBindings(false)
    }
  }

  // 某能力的可绑定 provider(种类匹配 + 已启用 + 已配 key;视觉解析还需支持视觉)
  function eligible(capability: AiCapability): ProviderConfigView[] {
    const kind = capabilityKind(capability)
    return view.providers.filter(
      (p) => p.kind === kind && p.enabled && p.configured && (capability !== 'vision' || p.vision),
    )
  }

  return (
    <div className="space-y-8">
      <ProviderSection
        title="视觉 / LLM 厂商"
        hint="产品视觉解析与概念文案用。粘贴 key → 保存 → 测试连通 → 可选拉取可用模型。"
        providers={llmProviders}
        bindings={bindings}
        keyInputs={keyInputs}
        baseUrlInputs={baseUrlInputs}
        busy={busy}
        onKeyInput={(prov, v) => setKeyInputs((m) => ({ ...m, [prov]: v }))}
        onBaseUrlInput={(prov, v) => setBaseUrlInputs((m) => ({ ...m, [prov]: v }))}
        onSave={saveKey}
        onClear={clearKey}
        onToggle={toggle}
        onTest={test}
        onPull={pull}
      />

      <ProviderSection
        title="3D 厂商"
        hint="文生 3D 服务(Tripo/Meshy 已接;Rodin/自定义待补)。绑定后 worker 走真实异步生成+预览图入库;未绑定回退占位。"
        providers={threeDProviders}
        bindings={bindings}
        keyInputs={keyInputs}
        baseUrlInputs={baseUrlInputs}
        busy={busy}
        onKeyInput={(prov, v) => setKeyInputs((m) => ({ ...m, [prov]: v }))}
        onBaseUrlInput={(prov, v) => setBaseUrlInputs((m) => ({ ...m, [prov]: v }))}
        onSave={saveKey}
        onClear={clearKey}
        onToggle={toggle}
        onTest={test}
        onPull={pull}
        threeD
      />

      {/* 能力绑定 */}
      <section className="rounded-2xl border border-line bg-sand-surface p-5 shadow-card">
        <h2 className="text-lg font-semibold">能力 → 模型绑定</h2>
        <p className="mt-1 text-sm text-ink-dim">
          每项能力选一个已启用的厂商与模型。视觉解析绑定后,发现 / 重新解析即用它识别 9 维;未绑定则回退环境变量或 Mock。
        </p>
        <div className="mt-4 grid gap-3">
          {CAPABILITIES.map((capability) => {
            const binding = bindings.find((b) => b.capability === capability)!
            const options = eligible(capability)
            const selected = options.find((o) => o.provider === binding.provider)
            const models = selected?.models ?? []
            return (
              <div key={capability} className="grid gap-2 rounded-xl border border-line bg-sand-s2 p-3 sm:grid-cols-[180px_1fr_1fr] sm:items-center">
                <span className="text-sm font-medium">{CAPABILITY_LABEL[capability]}</span>
                <select
                  value={binding.provider ?? ''}
                  onChange={(e) => {
                    const prov = (e.target.value || null) as AiProviderId | null
                    const first = prov ? (view.providers.find((p) => p.provider === prov)?.models[0] ?? null) : null
                    setBinding(capability, prov, first)
                  }}
                  className="rounded-lg border border-line-strong bg-sand px-3 py-2 text-sm outline-none focus:border-brand"
                >
                  <option value="">未绑定</option>
                  {options.map((o) => (
                    <option key={o.provider} value={o.provider}>{o.label}</option>
                  ))}
                  {options.length === 0 ? <option value="" disabled>先在上方启用并配置对应厂商</option> : null}
                </select>
                <select
                  value={binding.model ?? ''}
                  onChange={(e) => setBinding(capability, binding.provider, e.target.value || null)}
                  disabled={!binding.provider}
                  className="rounded-lg border border-line-strong bg-sand px-3 py-2 font-mono text-xs outline-none focus:border-brand disabled:opacity-50"
                >
                  <option value="">选择模型</option>
                  {binding.model && !models.includes(binding.model) ? <option value={binding.model}>{binding.model}(已选)</option> : null}
                  {models.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
            )
          })}
        </div>
        <button
          onClick={saveBindings}
          disabled={savingBindings}
          className="mt-4 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-ink disabled:opacity-50"
        >
          {savingBindings ? '保存中…' : '保存绑定'}
        </button>
      </section>

      {toast ? (
        <div className={'fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl px-4 py-2.5 text-sm font-medium shadow-lift ' + (toast.bad ? 'bg-[#c5372c] text-white' : 'bg-ink text-white')}>
          {toast.text}
        </div>
      ) : null}
    </div>
  )
}

function ProviderSection({
  title, hint, providers, bindings, keyInputs, baseUrlInputs, busy, onKeyInput, onBaseUrlInput, onSave, onClear, onToggle, onTest, onPull, threeD,
}: {
  title: string
  hint: string
  providers: ProviderConfigView[]
  bindings: CapabilityBindingView[]
  keyInputs: Record<string, string>
  baseUrlInputs: Record<string, string>
  busy: Record<string, string>
  onKeyInput: (provider: string, v: string) => void
  onBaseUrlInput: (provider: string, v: string) => void
  onSave: (p: ProviderConfigView) => void
  onClear: (p: ProviderConfigView) => void
  onToggle: (p: ProviderConfigView) => void
  onTest: (p: ProviderConfigView) => void
  onPull: (p: ProviderConfigView) => void
  threeD?: boolean
}) {
  const boundProviders = new Set(bindings.filter((b) => b.provider).map((b) => b.provider))
  return (
    <section>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 mb-3 text-sm text-ink-dim">{hint}</p>
      <div className="grid gap-3">
        {providers.map((p) => (
          <ProviderCard
            key={p.provider}
            p={p}
            isDefault={boundProviders.has(p.provider)}
            keyInput={keyInputs[p.provider] ?? ''}
            baseUrlInput={baseUrlInputs[p.provider] ?? ''}
            busy={busy[p.provider]}
            onKeyInput={(v) => onKeyInput(p.provider, v)}
            onBaseUrlInput={(v) => onBaseUrlInput(p.provider, v)}
            onSave={() => onSave(p)}
            onClear={() => onClear(p)}
            onToggle={() => onToggle(p)}
            onTest={() => onTest(p)}
            onPull={() => onPull(p)}
            threeD={threeD}
          />
        ))}
      </div>
    </section>
  )
}

function ProviderCard({
  p, isDefault, keyInput, baseUrlInput, busy, onKeyInput, onBaseUrlInput, onSave, onClear, onToggle, onTest, onPull, threeD,
}: {
  p: ProviderConfigView
  isDefault: boolean
  keyInput: string
  baseUrlInput: string
  busy: string | undefined
  onKeyInput: (v: string) => void
  onBaseUrlInput: (v: string) => void
  onSave: () => void
  onClear: () => void
  onToggle: () => void
  onTest: () => void
  onPull: () => void
  threeD?: boolean
}) {
  const active = p.enabled && p.configured
  return (
    <article className={'rounded-2xl border bg-sand-surface p-4 shadow-card transition ' + (active ? 'border-brand/50 ring-1 ring-brand/15' : 'border-line')}>
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="font-semibold">{p.label}</h3>
        <Switch on={p.enabled} onClick={onToggle} disabled={busy === 'toggling'} />
        <span className={'text-xs ' + (p.enabled ? 'text-brand' : 'text-ink-faint')}>{p.enabled ? '已启用' : '已停用'}</span>
        {isDefault ? <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-semibold text-brand">默认</span> : null}
        {p.vision ? <span className="rounded-md bg-sand-s2 px-1.5 py-0.5 text-[10px] text-ink-faint">支持视觉</span> : null}
        {p.applyUrl ? (
          <a href={p.applyUrl} target="_blank" rel="noreferrer" className="ml-auto text-xs text-brand hover:underline">
            申请密钥 ↗
          </a>
        ) : null}
      </div>

      {p.requiresBaseUrl ? (
        <>
          <label className="mt-3 block text-xs font-medium text-ink-dim">端点地址(OpenAI 兼容 baseUrl)</label>
          <input
            type="text"
            placeholder={p.baseUrl || 'http://localhost:11434/v1(Ollama)'}
            value={baseUrlInput}
            onChange={(e) => onBaseUrlInput(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-line-strong bg-sand px-3 py-2 font-mono text-xs outline-none focus:border-brand"
          />
        </>
      ) : null}

      <label className="mt-3 block text-xs font-medium text-ink-dim">
        API 密钥{p.requiresBaseUrl ? '(本地模型可留空)' : ''}
      </label>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <input
          type="password"
          autoComplete="new-password"
          data-1p-ignore
          data-lpignore="true"
          placeholder={p.configured ? `已配置(db)· ••••${p.apiKeyLast4 ?? ''}` : p.requiresBaseUrl ? '本地可留空;有鉴权才填' : '粘贴密钥后点保存'}
          value={keyInput}
          onChange={(e) => onKeyInput(e.target.value)}
          className="min-w-[16rem] flex-1 rounded-lg border border-line-strong bg-sand px-3 py-2 font-mono text-xs outline-none focus:border-brand"
        />
        <button onClick={onSave} disabled={Boolean(busy)} className="rounded-lg bg-brand px-3 py-2 text-xs font-medium text-white hover:bg-brand-ink disabled:opacity-50">
          {busy === 'saving' ? '保存中…' : '保存密钥'}
        </button>
        {p.configured ? (
          <button onClick={onClear} disabled={Boolean(busy)} className="rounded-lg border border-line-strong px-3 py-2 text-xs font-medium text-ink-dim hover:bg-sand-s2 disabled:opacity-50">
            {busy === 'clearing' ? '清除中…' : '清除'}
          </button>
        ) : null}
        <button
          onClick={onTest}
          disabled={Boolean(busy) || (!p.configured && !keyInput.trim())}
          title={threeD ? '调 3D 厂商余额/账户端点探活（tripo/meshy）' : undefined}
          className="rounded-lg border border-line-strong px-3 py-2 text-xs font-medium text-ink-dim hover:bg-sand-s2 disabled:opacity-50"
        >
          {busy === 'testing' ? '测试中…' : '测试连通'}
        </button>
      </div>

      {!threeD ? (
        <button
          onClick={onPull}
          disabled={Boolean(busy) || (!p.configured && !keyInput.trim())}
          className="mt-2 rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-medium text-ink-dim hover:bg-sand-s2 disabled:opacity-50"
          title="用该 Key 调官方 /models 拉取实际可用模型"
        >
          {busy === 'pulling' ? '拉取中…' : `↻ 用 key 拉取可用模型${p.fetchedCount ? `(已拉 ${p.fetchedCount})` : ''}`}
        </button>
      ) : null}

      {p.lastTestStatus !== 'untested' ? (
        <div className="mt-2.5">
          <span
            title={p.lastTestMessage ?? undefined}
            className={'rounded-full px-2.5 py-1 text-[11px] font-medium ' + (p.lastTestStatus === 'ok' ? 'bg-[#eefaf3] text-[#0f8a4d]' : 'bg-[#fef0ef] text-[#c5372c]')}
          >
            {p.lastTestStatus === 'ok' ? '✓ ' : '✕ '}
            {(p.lastTestMessage ?? '').slice(0, 60) || (p.lastTestStatus === 'ok' ? '连通正常' : '连通失败')}
          </span>
        </div>
      ) : null}
    </article>
  )
}
