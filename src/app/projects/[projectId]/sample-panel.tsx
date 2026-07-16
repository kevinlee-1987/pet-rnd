'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { allowedSampleTransitions, sampleNextStep, type SampleStatus } from '@/modules/sourcing-sampling/domain/sample-state'
import { Collapsible } from '../../_shared/collapsible'

interface Sample {
  id: string
  version: number
  status: SampleStatus
  supplierName: string
  definitionVersion: number | null
  bomVersion: number | null
  review: { conclusion: string; issues: string[] } | null
}

interface Ref {
  id: string
  version: number
}

interface Supplier {
  id: string
  code: string
  name: string
}

interface SamplePanelProps {
  projectId: string
  samples: Sample[]
  frozenDefinitions: Ref[]
  frozenBoms: Ref[]
  suppliers: Supplier[]
}

const statusLabels: Record<string, string> = {
  REQUESTED: '已请求',
  IN_PRODUCTION: '生产中',
  RECEIVED: '已收样',
  UNDER_REVIEW: '评审中',
  APPROVED: '已批准',
  REVISION_REQUIRED: '需整改',
  REJECTED: '已否决',
}

function statusClass(status: string): string {
  if (status === 'APPROVED') return 'bg-brand-soft text-brand'
  if (status === 'REJECTED') return 'bg-red-100 text-red-700'
  if (status === 'REVISION_REQUIRED') return 'bg-amber-100 text-amber-700'
  return 'bg-sand-chip text-ink-dim'
}

export function SamplePanel({ projectId, samples, frozenDefinitions, frozenBoms, suppliers }: SamplePanelProps) {
  const router = useRouter()
  const [form, setForm] = useState<Record<string, string>>({})
  const [review, setReview] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)

  async function call(url: string, method: string, body: unknown, done: string) {
    setBusy(true)
    setMessage('')
    setError(false)
    try {
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const payload = (await response.json()) as { ok: boolean; error?: { message: string } }
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message ?? '操作失败')
      setMessage(done)
      router.refresh()
    } catch (err) {
      setError(true)
      setMessage(err instanceof Error ? err.message : '操作失败')
    } finally {
      setBusy(false)
    }
  }

  const canCreate = form.supplierId && form.definitionVersionId && form.bomVersionId && !busy
  const blocked = frozenDefinitions.length === 0 || frozenBoms.length === 0

  return (
    <div className="rounded-2xl border border-line bg-sand-surface p-6">
      <h2 className="text-lg font-semibold">样品与打样</h2>
      <p className="mt-1 text-xs leading-5 text-ink-faint">
        每个样品明确引用一个供应商、一个冻结的产品定义版本和一个冻结的 BOM 版本，避免使用错误资料。
      </p>

      <div className="mt-4">
       <Collapsible title={samples.length === 0 ? '＋ 请求打样' : '＋ 新样品'} defaultOpen={samples.length === 0}>
        <div className="flex flex-wrap items-end gap-2">
        <select value={form.supplierId ?? ''} onChange={(e) => setForm((p) => ({ ...p, supplierId: e.target.value }))} className="rounded-lg border border-line bg-sand px-2 py-1.5 text-xs outline-none focus:border-brand">
          <option value="">供应商…</option>
          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
        </select>
        <select value={form.definitionVersionId ?? ''} onChange={(e) => setForm((p) => ({ ...p, definitionVersionId: e.target.value }))} className="rounded-lg border border-line bg-sand-s2 px-2 py-1.5 text-xs outline-none focus:border-brand">
          <option value="">冻结定义…</option>
          {frozenDefinitions.map((d) => <option key={d.id} value={d.id}>定义 v{d.version}</option>)}
        </select>
        <select value={form.bomVersionId ?? ''} onChange={(e) => setForm((p) => ({ ...p, bomVersionId: e.target.value }))} className="rounded-lg border border-line bg-sand-s2 px-2 py-1.5 text-xs outline-none focus:border-brand">
          <option value="">冻结 BOM…</option>
          {frozenBoms.map((b) => <option key={b.id} value={b.id}>BOM v{b.version}</option>)}
        </select>
        <button
          type="button"
          disabled={!canCreate}
          onClick={() => call(`/api/projects/${projectId}/samples`, 'POST', {
            supplierId: form.supplierId,
            definitionVersionId: form.definitionVersionId,
            bomVersionId: form.bomVersionId,
          }, '已请求样品')}
          className="rounded-full border border-brand/40 px-4 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-60"
        >
          请求打样
        </button>
        {blocked ? <p className="w-full text-xs text-amber-700">需先冻结一个产品定义版本和一个 BOM 版本才能打样。</p> : null}
        {message ? <p className={error ? 'w-full text-xs text-red-600' : 'w-full text-xs text-brand'}>{message}</p> : null}
        </div>
       </Collapsible>
      </div>

      <div className="mt-4 grid gap-3">
        {samples.map((sample) => (
          <div key={sample.id} className="rounded-xl border border-line bg-sand-s2 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-medium">样品 v{sample.version}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] ${statusClass(sample.status)}`}>
                  {statusLabels[sample.status] ?? sample.status}
                </span>
              </div>
              <span className="text-xs text-ink-faint">
                {sample.supplierName} · 定义 v{sample.definitionVersion ?? '—'} · BOM v{sample.bomVersion ?? '—'}
              </span>
            </div>

            {sample.review ? (
              <div className="mt-2 rounded-lg bg-sand-s2 px-3 py-2 text-xs text-ink-dim">
                <span className="text-ink-faint">评审：</span>{sample.review.conclusion}
                {sample.review.issues.length > 0 ? (
                  <ul className="mt-1 list-inside list-disc text-red-600">
                    {sample.review.issues.map((issue, i) => <li key={i}>{issue}</li>)}
                  </ul>
                ) : null}
              </div>
            ) : null}

            {(() => {
              const next = sampleNextStep(sample.status)
              const others = allowedSampleTransitions(sample.status).filter((t) => t !== next)
              return (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {next ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => call(`/api/samples/${sample.id}`, 'PATCH', { status: next }, `已推进到 ${statusLabels[next] ?? next}`)}
                      className="rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-ink disabled:opacity-60"
                    >
                      推进下一步：{statusLabels[next] ?? next} →
                    </button>
                  ) : null}
                  {others.map((t) => (
                    <button
                      key={t}
                      type="button"
                      disabled={busy}
                      onClick={() => call(`/api/samples/${sample.id}`, 'PATCH', { status: t }, `已流转到 ${statusLabels[t] ?? t}`)}
                      className="rounded-full border border-line-strong px-3 py-1 text-[11px] font-medium text-ink-dim transition hover:border-brand hover:text-brand disabled:opacity-60"
                    >
                      {statusLabels[t] ?? t}
                    </button>
                  ))}
                </div>
              )
            })()}

            {sample.status === 'UNDER_REVIEW' ? (
              <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
                <input
                  value={review[sample.id] ?? ''}
                  onChange={(e) => setReview((p) => ({ ...p, [sample.id]: e.target.value }))}
                  placeholder="评审结论（可含问题，用；分隔）"
                  className="min-w-[220px] flex-1 rounded-lg border border-line bg-sand-s2 px-2 py-1.5 text-xs outline-none focus:border-brand"
                />
                <button
                  type="button"
                  disabled={busy || !review[sample.id]?.trim()}
                  onClick={() => {
                    const raw = review[sample.id] ?? ''
                    const [conclusion, ...rest] = raw.split('；')
                    call(`/api/samples/${sample.id}`, 'PATCH', { conclusion, issues: rest.map((r) => r.trim()).filter(Boolean) }, '已记录评审')
                  }}
                  className="rounded-full border border-brand/40 px-3 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand-soft disabled:opacity-60"
                >
                  记录评审
                </button>
              </div>
            ) : null}
          </div>
        ))}
        {samples.length === 0 ? <p className="text-xs text-ink-faint">还没有样品。</p> : null}
      </div>
    </div>
  )
}
