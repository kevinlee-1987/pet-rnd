'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

interface Option {
  id: string
  title: string
}

interface ConceptCreateFormProps {
  approvedOpportunities: Option[]
  initialOpportunityId?: string
}

export function ConceptCreateForm({ approvedOpportunities, initialOpportunityId = '' }: ConceptCreateFormProps) {
  const router = useRouter()
  // 从机会详情「建概念」进来时,预选机会并按机会标题预填概念标题,少填一步。
  const preOpp = approvedOpportunities.find((o) => o.id === initialOpportunityId)
  const [opportunityId, setOpportunityId] = useState(preOpp ? preOpp.id : '')
  const [title, setTitle] = useState(preOpp ? `${preOpp.title} · 概念` : '')
  const [summary, setSummary] = useState('')
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [message, setMessage] = useState('')

  async function submit() {
    setState('loading')
    setMessage('')
    try {
      const response = await fetch('/api/concepts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ opportunityId, title, summary }),
      })
      const payload = (await response.json()) as { ok: boolean; data?: { conceptId: string }; error?: { message: string } }
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message ?? '概念创建失败')
      setState('idle')
      // 创建后直接进概念详情,接着挂 AI 图/评审。
      if (payload.data?.conceptId) router.push(`/concepts/${payload.data.conceptId}`)
      else router.refresh()
    } catch (error) {
      setState('error')
      setMessage(error instanceof Error ? error.message : '概念创建失败')
    }
  }

  const canSubmit = opportunityId && title.trim() && summary.trim() && state !== 'loading'

  return (
    <div className="rounded-2xl border border-line bg-sand-surface p-6 shadow-card">
      <h2 className="text-lg font-semibold">从已批准机会创建概念</h2>
      <p className="mt-1 text-xs leading-5 text-ink-faint">
        只有状态为「已批准」的机会才能派生概念。概念会自动创建第 1 版。
      </p>
      <div className="mt-4 flex flex-col gap-3">
        <select
          value={opportunityId}
          onChange={(event) => setOpportunityId(event.target.value)}
          className="w-full rounded-xl border border-line-strong bg-sand-s2 px-3 py-2 text-sm text-ink outline-none transition focus:border-brand"
        >
          <option value="">选择一个已批准的机会…</option>
          {approvedOpportunities.map((option) => (
            <option key={option.id} value={option.id}>
              {option.title}
            </option>
          ))}
        </select>
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          className="w-full rounded-xl border border-line-strong bg-sand-s2 px-3 py-2 text-sm text-ink outline-none transition focus:border-brand"
          placeholder="概念标题"
        />
        <textarea
          value={summary}
          onChange={(event) => setSummary(event.target.value)}
          rows={2}
          className="w-full rounded-xl border border-line-strong bg-sand-s2 px-3 py-2 text-sm text-ink outline-none transition focus:border-brand"
          placeholder="概念说明：造型、材料方向、差异点等（第 1 版内容）"
        />
        <button
          type="button"
          onClick={submit}
          disabled={!canSubmit}
          className="self-start rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-ink disabled:cursor-not-allowed disabled:opacity-60"
        >
          {state === 'loading' ? '创建中...' : '创建概念'}
        </button>
        {approvedOpportunities.length === 0 ? (
          <p className="text-xs text-ink-faint">还没有已批准的机会，先在机会页把一个机会推进到「已批准」。</p>
        ) : null}
        {message ? <p className="text-xs text-red-600">{message}</p> : null}
      </div>
    </div>
  )
}
