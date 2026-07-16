'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Collapsible } from '../../_shared/collapsible'

interface DefinitionVersion {
  id: string
  version: number
  status: string
  content: { brief: string; specification: string }
}

interface DefinitionPanelProps {
  projectId: string
  definitions: DefinitionVersion[]
  /** 首个版本的 brief 预填种子(来自项目/概念),减少空白页。 */
  seedBrief?: string
}

const statusLabels: Record<string, string> = {
  DRAFT: '草稿',
  FROZEN: '已冻结',
  SUPERSEDED: '已被取代',
}

export function DefinitionPanel({ projectId, definitions, seedBrief = '' }: DefinitionPanelProps) {
  const router = useRouter()
  // 还没有任何定义版本时,用种子预填 brief(有历史版本则留空,避免重复模板)。
  const [brief, setBrief] = useState(definitions.length === 0 ? seedBrief : '')
  const [specification, setSpecification] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)

  async function create() {
    setBusy(true)
    setMessage('')
    setError(false)
    try {
      const response = await fetch(`/api/projects/${projectId}/definitions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brief, specification }),
      })
      const payload = (await response.json()) as { ok: boolean; error?: { message: string } }
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message ?? '创建失败')
      setBrief('')
      setSpecification('')
      setMessage('已创建草稿版本')
      router.refresh()
    } catch (err) {
      setError(true)
      setMessage(err instanceof Error ? err.message : '创建失败')
    } finally {
      setBusy(false)
    }
  }

  async function freeze(definitionId: string) {
    setBusy(true)
    setMessage('')
    setError(false)
    try {
      const response = await fetch(`/api/projects/${projectId}/definitions/${definitionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ freeze: true }),
      })
      const payload = (await response.json()) as { ok: boolean; error?: { message: string } }
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message ?? '冻结失败')
      setMessage('已冻结，其它已冻结版本被取代')
      router.refresh()
    } catch (err) {
      setError(true)
      setMessage(err instanceof Error ? err.message : '冻结失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-sand-surface p-6">
      <h2 className="text-lg font-semibold">产品定义</h2>
      <p className="mt-1 text-xs leading-5 text-ink-faint">
        版本化规格与开发 Brief。冻结后不可修改，只能创建新版本；冻结新版本会取代旧的冻结版本。
      </p>

      <div className="mt-4">
       <Collapsible title={definitions.length === 0 ? '＋ 新建产品定义（第 1 版）' : '＋ 新建定义版本'} defaultOpen={definitions.length === 0}>
        <div className="flex flex-col gap-2">
        <textarea
          value={brief}
          onChange={(event) => setBrief(event.target.value)}
          rows={2}
          className="w-full rounded-xl border border-line bg-sand px-3 py-2 text-sm outline-none transition focus:border-brand"
          placeholder="开发 Brief：目标、卖点、约束"
        />
        <textarea
          value={specification}
          onChange={(event) => setSpecification(event.target.value)}
          rows={2}
          className="w-full rounded-xl border border-line bg-sand px-3 py-2 text-sm outline-none transition focus:border-brand"
          placeholder="规格：尺寸区间、材料方向、结构要点（非工程定版）"
        />
        <button
          type="button"
          onClick={create}
          disabled={busy || !brief.trim() || !specification.trim()}
          className="self-start rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-ink disabled:cursor-not-allowed disabled:opacity-60"
        >
          新建定义版本
        </button>
        {message ? (
          <p className={error ? 'text-xs text-red-600' : 'text-xs text-brand'}>{message}</p>
        ) : null}
        </div>
       </Collapsible>
      </div>

      <div className="mt-5 grid gap-3">
        {definitions.map((definition) => (
          <div key={definition.id} className="rounded-xl border border-line bg-sand-s2 p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="font-medium">v{definition.version}</span>
                <span
                  className={
                    definition.status === 'FROZEN'
                      ? 'rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] text-brand'
                      : definition.status === 'SUPERSEDED'
                        ? 'rounded-full bg-sand-chip px-2.5 py-0.5 text-[11px] text-ink-dim'
                        : 'rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] text-amber-700'
                  }
                >
                  {statusLabels[definition.status] ?? definition.status}
                </span>
              </div>
              {definition.status === 'DRAFT' ? (
                <button
                  type="button"
                  onClick={() => freeze(definition.id)}
                  disabled={busy}
                  className="rounded-full bg-brand px-4 py-1.5 text-[11px] font-semibold text-white transition hover:bg-brand-ink disabled:opacity-60"
                >
                  ✓ 冻结此版本（推进）
                </button>
              ) : null}
            </div>
            <p className="mt-2 text-xs text-ink-dim">
              <span className="text-ink-faint">Brief：</span>
              {definition.content.brief}
            </p>
            <p className="mt-1 text-xs text-ink-dim">
              <span className="text-ink-faint">规格：</span>
              {definition.content.specification}
            </p>
          </div>
        ))}
        {definitions.length === 0 ? (
          <p className="text-xs text-ink-faint">还没有产品定义版本。用上方表单创建第一版。</p>
        ) : null}
      </div>
    </div>
  )
}
