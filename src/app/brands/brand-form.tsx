'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

interface BrandFormProps {
  brand?: {
    id: string
    name: string
    domain: string
    enabled: boolean
    policy: unknown
  }
}

function defaultPolicy() {
  return JSON.stringify({
    adapterType: 'http-sitemap',
    sitemapUrl: 'https://example.com/sitemap.xml',
    productUrlIncludes: '/products/',
    limit: 10,
  }, null, 2)
}

export function BrandForm({ brand }: BrandFormProps) {
  const router = useRouter()
  const [name, setName] = useState(brand?.name ?? '')
  const [domain, setDomain] = useState(brand?.domain ?? '')
  const [enabled, setEnabled] = useState(brand?.enabled ?? true)
  const [policy, setPolicy] = useState(brand ? JSON.stringify(brand.policy, null, 2) : defaultPolicy())
  const [state, setState] = useState<'idle' | 'saving' | 'done' | 'error'>('idle')
  const [message, setMessage] = useState('')

  async function submit() {
    setState('saving')
    setMessage('')

    try {
      const parsedPolicy = policy.trim() ? JSON.parse(policy) : undefined
      const response = await fetch(brand ? `/api/brands/${brand.id}` : '/api/brands', {
        method: brand ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          domain,
          enabled,
          policy: parsedPolicy,
        }),
      })
      const payload = await response.json() as {
        ok: boolean
        error?: { message: string }
      }

      if (!response.ok || !payload.ok) {
        throw new Error(payload.error?.message ?? '保存失败')
      }

      setState('done')
      setMessage(brand ? '已更新品牌来源' : '已创建品牌来源')
      router.refresh()
    } catch (error) {
      setState('error')
      setMessage(error instanceof Error ? error.message : '保存失败')
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-sand-surface p-6">
      <h2 className="text-xl font-semibold">{brand ? '编辑品牌来源' : '新增品牌来源'}</h2>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <label className="space-y-2">
          <span className="text-sm text-ink-dim">品牌名称</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="w-full rounded-xl border border-line bg-sand-s2 px-4 py-3 text-sm outline-none transition focus:border-brand"
            placeholder="Example Pet Brand"
          />
        </label>
        <label className="space-y-2">
          <span className="text-sm text-ink-dim">官网域名</span>
          <input
            value={domain}
            onChange={(event) => setDomain(event.target.value)}
            className="w-full rounded-xl border border-line bg-sand-s2 px-4 py-3 text-sm outline-none transition focus:border-brand"
            placeholder="example.com"
          />
        </label>
      </div>
      <label className="mt-4 flex items-center gap-3 text-sm text-ink-dim">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(event) => setEnabled(event.target.checked)}
          className="h-4 w-4 accent-emerald-300"
        />
        启用来源
      </label>
      <label className="mt-4 block space-y-2">
        <span className="text-sm text-ink-dim">Policy JSON</span>
        <textarea
          value={policy}
          onChange={(event) => setPolicy(event.target.value)}
          rows={8}
          className="w-full rounded-xl border border-line bg-sand-s2 px-4 py-3 font-mono text-xs leading-5 outline-none transition focus:border-brand"
        />
      </label>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={submit}
          disabled={state === 'saving'}
          className="rounded-full bg-emerald-300 px-5 py-2 text-sm font-semibold text-neutral-950 transition hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {state === 'saving' ? '保存中...' : '保存'}
        </button>
        {message ? (
          <p className={state === 'error' ? 'text-sm text-red-600' : 'text-sm text-brand'}>
            {message}
          </p>
        ) : null}
      </div>
    </div>
  )
}
