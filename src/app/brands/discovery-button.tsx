'use client'

import { useState } from 'react'

interface DiscoveryButtonProps {
  brandId: string
}

export function DiscoveryButton({ brandId }: DiscoveryButtonProps) {
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle')
  const [message, setMessage] = useState<string>('')

  async function triggerDiscovery() {
    setState('loading')
    setMessage('')

    try {
      const response = await fetch(`/api/brands/${brandId}/discover`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const payload = await response.json() as {
        ok: boolean
        data?: { queueJobId: string }
        error?: { message: string }
      }

      if (!response.ok || !payload.ok) {
        throw new Error(payload.error?.message ?? '发现任务创建失败')
      }

      setState('done')
      setMessage(`已入队：${payload.data?.queueJobId}`)
    } catch (error) {
      setState('error')
      setMessage(error instanceof Error ? error.message : '发现任务创建失败')
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={triggerDiscovery}
        disabled={state === 'loading'}
        className="rounded-full bg-emerald-300 px-4 py-2 text-sm font-semibold text-neutral-950 transition hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {state === 'loading' ? '正在入队...' : '触发发现任务'}
      </button>
      {message ? (
        <p className={state === 'error' ? 'text-xs text-red-600' : 'text-xs text-brand'}>
          {message}
        </p>
      ) : null}
    </div>
  )
}
