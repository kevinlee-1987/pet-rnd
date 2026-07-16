'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

interface Option {
  id: string
  title: string
  imageUrl: string | null
  brandName: string | null
}

function sized(url: string): string {
  if (!url.includes('cdn.shopify.com')) return url
  return url.includes('?') ? `${url}&width=320` : `${url}?width=320`
}

interface OpportunityCreateFormProps {
  inspirations: Option[]
}

export function OpportunityCreateForm({ inspirations }: OpportunityCreateFormProps) {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [problem, setProblem] = useState('')
  const [audience, setAudience] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [message, setMessage] = useState('')

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function submit() {
    setState('loading')
    setMessage('')
    try {
      const response = await fetch('/api/opportunities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          problem,
          audience: audience || undefined,
          inspirationIds: [...selected],
        }),
      })
      const payload = (await response.json()) as { ok: boolean; data?: { opportunityId: string }; error?: { message: string } }
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message ?? '机会创建失败')
      setState('idle')
      // 创建后直接进机会详情,接着评分/一键批准。
      if (payload.data?.opportunityId) router.push(`/opportunities/${payload.data.opportunityId}`)
      else router.refresh()
    } catch (error) {
      setState('error')
      setMessage(error instanceof Error ? error.message : '机会创建失败')
    }
  }

  const canSubmit = title.trim() && problem.trim() && selected.size > 0 && state !== 'loading'

  const field = 'w-full rounded-xl border border-line-strong bg-sand-s2 px-3 py-2 text-sm text-ink outline-none transition focus:border-brand'

  return (
    <div className="rounded-2xl border border-line bg-sand-surface p-6 shadow-card">
      <h2 className="text-lg font-semibold">从灵感创建机会</h2>
      <p className="mt-1 text-xs leading-5 text-ink-faint">
        组合多个灵感为一个机会,说明为什么开发。所选灵感会作为证据引用。
      </p>
      <div className="mt-4 flex flex-col gap-3">
        <input value={title} onChange={(e) => setTitle(e.target.value)} className={field} placeholder="机会标题" />
        <textarea value={problem} onChange={(e) => setProblem(e.target.value)} rows={2} className={field} placeholder="问题陈述：要解决什么用户问题" />
        <input value={audience} onChange={(e) => setAudience(e.target.value)} className={field} placeholder="目标人群（可选）" />

        <div className="rounded-xl border border-line bg-sand-s2 p-3">
          <p className="text-xs font-semibold text-ink-dim">
            选择证据灵感（至少一个）{selected.size > 0 ? <span className="ml-1 font-normal text-brand">· 已选 {selected.size}</span> : null}
          </p>
          {inspirations.length > 0 ? (
            <div className="mt-2.5 grid max-h-72 grid-cols-3 gap-2 overflow-auto sm:grid-cols-4 md:grid-cols-5">
              {inspirations.map((option) => {
                const on = selected.has(option.id)
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => toggle(option.id)}
                    title={option.title}
                    className={
                      'group relative overflow-hidden rounded-lg border text-left transition ' +
                      (on ? 'border-brand ring-2 ring-brand/30' : 'border-line hover:border-line-strong')
                    }
                  >
                    {option.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={sized(option.imageUrl)} alt={option.title} loading="lazy" className="aspect-square w-full bg-sand object-cover" />
                    ) : (
                      <div className="grid aspect-square w-full place-items-center bg-sand text-[10px] text-ink-faint">无图</div>
                    )}
                    {on ? (
                      <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-brand text-[11px] font-bold text-white">✓</span>
                    ) : null}
                    <span className="block truncate px-1.5 py-1 text-[11px] leading-tight text-ink-dim">{option.title}</span>
                  </button>
                )
              })}
            </div>
          ) : (
            <p className="mt-2 text-xs text-ink-faint">还没有灵感,先去 <a href="/library" className="text-brand">产品库</a> 收藏一些。</p>
          )}
        </div>

        <button
          type="button"
          onClick={submit}
          disabled={!canSubmit}
          className="self-start rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-ink disabled:cursor-not-allowed disabled:opacity-60"
        >
          {state === 'loading' ? '创建中...' : '创建机会'}
        </button>
        {message ? <p className="text-xs text-red-600">{message}</p> : null}
      </div>
    </div>
  )
}
