'use client'

import { useState } from 'react'

interface FetchProductFormProps {
  brandId: string
}

export function FetchProductForm({ brandId }: FetchProductFormProps) {
  const [url, setUrl] = useState('')
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle')
  const [message, setMessage] = useState('')

  async function submit() {
    setState('loading')
    setMessage('')

    try {
      const response = await fetch(`/api/brands/${brandId}/fetch-product`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      })
      const payload = await response.json() as {
        ok: boolean
        data?: { queueJobId: string }
        error?: { message: string }
      }

      if (!response.ok || !payload.ok) {
        throw new Error(payload.error?.message ?? '产品抓取任务创建失败')
      }

      setState('done')
      setMessage(`已入队：${payload.data?.queueJobId}`)
    } catch (error) {
      setState('error')
      setMessage(error instanceof Error ? error.message : '产品抓取任务创建失败')
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-sand-s2 p-4">
      <h3 className="text-sm font-semibold text-ink">手动抓取产品 URL</h3>
      <p className="mt-1 text-xs leading-5 text-ink-faint">
        用于快速验证单个产品页，不依赖 sitemap。
      </p>
      <div className="mt-3 flex flex-col gap-2">
        <input
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          className="w-full rounded-xl border border-line bg-sand-s2 px-3 py-2 text-xs outline-none transition focus:border-brand"
          placeholder="https://example.com/products/item"
        />
        <button
          type="button"
          onClick={submit}
          disabled={state === 'loading'}
          className="rounded-full border border-brand/40 px-4 py-2 text-xs font-semibold text-brand transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-60"
        >
          {state === 'loading' ? '正在入队...' : '抓取产品'}
        </button>
      </div>
      {message ? (
        <p className={state === 'error' ? 'mt-2 text-xs text-red-600' : 'mt-2 text-xs text-brand'}>
          {message}
        </p>
      ) : null}
    </div>
  )
}
