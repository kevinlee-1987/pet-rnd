'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

interface Option {
  id: string
  title: string
}

interface ProjectCreateFormProps {
  approvedConcepts: Option[]
  initialConceptId?: string
}

/** 根据概念标题+日期生成一个项目编号建议(用户可改)。 */
function suggestCode(): string {
  const d = new Date()
  const yymm = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}`
  const rand = Math.random().toString(36).slice(2, 5).toUpperCase()
  return `PRJ-${yymm}-${rand}`
}

export function ProjectCreateForm({ approvedConcepts, initialConceptId = '' }: ProjectCreateFormProps) {
  const router = useRouter()
  // 从概念详情「转项目」进来时,预选概念、按概念标题预填项目名、给出编号建议。
  const preConcept = approvedConcepts.find((c) => c.id === initialConceptId)
  const [conceptId, setConceptId] = useState(preConcept ? preConcept.id : '')
  const [code, setCode] = useState(preConcept ? suggestCode() : '')
  const [name, setName] = useState(preConcept ? preConcept.title : '')
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [message, setMessage] = useState('')

  async function submit() {
    setState('loading')
    setMessage('')
    try {
      const response = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conceptId, code, name }),
      })
      const payload = (await response.json()) as { ok: boolean; data?: { projectId: string }; error?: { message: string } }
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message ?? '项目创建失败')
      setState('idle')
      // 创建后直接进项目详情,接着走开发资料(定义→BOM→…),不停在列表。
      if (payload.data?.projectId) router.push(`/projects/${payload.data.projectId}`)
      else router.refresh()
    } catch (error) {
      setState('error')
      setMessage(error instanceof Error ? error.message : '项目创建失败')
    }
  }

  const canSubmit = conceptId && code.trim() && name.trim() && state !== 'loading'

  return (
    <div className="rounded-2xl border border-line bg-sand-surface p-6 shadow-card">
      <h2 className="text-lg font-semibold">从已批准概念创建开发项目</h2>
      <p className="mt-1 text-xs leading-5 text-ink-faint">
        只有状态为「已批准」的概念可转为项目。转换会冻结当前最新版本作为项目依据，并将概念置为「已转项目」。
      </p>
      <div className="mt-4 flex flex-col gap-3">
        <select
          value={conceptId}
          onChange={(event) => setConceptId(event.target.value)}
          className="w-full rounded-xl border border-line-strong bg-sand-s2 px-3 py-2 text-sm text-ink outline-none transition focus:border-brand"
        >
          <option value="">选择一个已批准的概念…</option>
          {approvedConcepts.map((option) => (
            <option key={option.id} value={option.id}>
              {option.title}
            </option>
          ))}
        </select>
        <input
          value={code}
          onChange={(event) => setCode(event.target.value)}
          className="w-full rounded-xl border border-line-strong bg-sand-s2 px-3 py-2 text-sm text-ink outline-none transition focus:border-brand"
          placeholder="项目编号（租户内唯一），如 PRJ-2026-001"
        />
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="w-full rounded-xl border border-line-strong bg-sand-s2 px-3 py-2 text-sm text-ink outline-none transition focus:border-brand"
          placeholder="项目名称"
        />
        <button
          type="button"
          onClick={submit}
          disabled={!canSubmit}
          className="self-start rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-ink disabled:cursor-not-allowed disabled:opacity-60"
        >
          {state === 'loading' ? '创建中...' : '创建项目'}
        </button>
        {approvedConcepts.length === 0 ? (
          <p className="text-xs text-ink-faint">还没有已批准的概念，先在概念页把一个概念推进到「已批准」。</p>
        ) : null}
        {message ? <p className="text-xs text-red-600">{message}</p> : null}
      </div>
    </div>
  )
}
