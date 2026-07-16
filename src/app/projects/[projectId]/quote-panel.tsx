'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Collapsible } from '../../_shared/collapsible'

interface Row {
  supplierId: string
  supplierName: string
  version: number
  currency: string
  totalCost: string
  delta: string | null
  moq: number | null
  sampleFee: string | null
  toolingFee: string | null
  leadDays: number | null
}

interface Supplier {
  id: string
  code: string
  name: string
}

interface QuotePanelProps {
  projectId: string
  targetCost: string | null
  rows: Row[]
  suppliers: Supplier[]
}

export function QuotePanel({ projectId, targetCost, rows, suppliers }: QuotePanelProps) {
  const router = useRouter()
  const [form, setForm] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)

  function set(key: string, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function submit() {
    setBusy(true)
    setMessage('')
    setError(false)
    try {
      const response = await fetch(`/api/projects/${projectId}/quotes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierId: form.supplierId,
          totalCost: form.totalCost,
          moq: form.moq || undefined,
          sampleFee: form.sampleFee || undefined,
          toolingFee: form.toolingFee || undefined,
          leadDays: form.leadDays || undefined,
        }),
      })
      const payload = (await response.json()) as { ok: boolean; error?: { message: string } }
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message ?? '报价创建失败')
      setForm({ supplierId: form.supplierId })
      setMessage('已记录报价（新版本）')
      router.refresh()
    } catch (err) {
      setError(true)
      setMessage(err instanceof Error ? err.message : '报价创建失败')
    } finally {
      setBusy(false)
    }
  }

  const canSubmit = form.supplierId && form.totalCost && !busy

  return (
    <div className="rounded-2xl border border-line bg-sand-surface p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">供应商报价比较</h2>
        <span className="text-xs text-ink-dim">
          目标成本（冻结 BOM）：
          <span className="ml-1 font-mono text-brand">{targetCost ?? '未冻结 BOM'}</span>
        </span>
      </div>
      <p className="mt-1 text-xs leading-5 text-ink-faint">
        每个供应商取最新报价版本，按总额升序；Δ 为与目标成本的差额（负数=低于目标）。
      </p>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-xs">
          <thead className="text-ink-faint">
            <tr>
              <th className="py-1.5 font-normal">供应商</th>
              <th className="py-1.5 font-normal">版本</th>
              <th className="py-1.5 text-right font-normal">总额</th>
              <th className="py-1.5 text-right font-normal">Δ 目标</th>
              <th className="py-1.5 text-right font-normal">MOQ</th>
              <th className="py-1.5 text-right font-normal">打样费</th>
              <th className="py-1.5 text-right font-normal">模具费</th>
              <th className="py-1.5 text-right font-normal">交期(天)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row, index) => (
              <tr key={row.supplierId} className={index === 0 ? 'bg-brand-soft/40 font-medium text-brand' : ''}>
                <td className="rounded-l-lg py-1.5 pl-2">
                  {row.supplierName}
                  {index === 0 ? <span className="ml-2 rounded-full bg-brand px-2 py-0.5 text-[10px] font-semibold text-white">✓ 最优</span> : null}
                </td>
                <td className="py-1.5 font-mono">v{row.version}</td>
                <td className="py-1.5 text-right font-mono">{row.currency} {row.totalCost}</td>
                <td className={`py-1.5 text-right font-mono ${row.delta && row.delta.startsWith('-') ? 'text-brand' : row.delta ? 'text-red-600' : 'text-ink-faint'}`}>
                  {row.delta ?? '—'}
                </td>
                <td className="py-1.5 text-right font-mono">{row.moq ?? '—'}</td>
                <td className="py-1.5 text-right font-mono">{row.sampleFee ?? '—'}</td>
                <td className="py-1.5 text-right font-mono">{row.toolingFee ?? '—'}</td>
                <td className="py-1.5 text-right font-mono">{row.leadDays ?? '—'}</td>
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr><td colSpan={8} className="py-4 text-center text-ink-faint">暂无报价。用下方表单记录第一条。</td></tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="mt-4">
       <Collapsible title={rows.length === 0 ? '＋ 记录供应商报价' : '＋ 新报价'} defaultOpen={rows.length === 0}>
        <div className="flex flex-wrap items-end gap-2">
        <select
          value={form.supplierId ?? ''}
          onChange={(e) => set('supplierId', e.target.value)}
          className="rounded-lg border border-line bg-sand px-2 py-1.5 text-xs outline-none focus:border-brand"
        >
          <option value="">选择供应商…</option>
          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
        </select>
        <input value={form.totalCost ?? ''} onChange={(e) => set('totalCost', e.target.value)} placeholder="报价总额" className="w-24 rounded-lg border border-line bg-sand-s2 px-2 py-1.5 text-xs outline-none focus:border-brand" />
        <input value={form.moq ?? ''} onChange={(e) => set('moq', e.target.value)} placeholder="MOQ" className="w-16 rounded-lg border border-line bg-sand-s2 px-2 py-1.5 text-xs outline-none focus:border-brand" />
        <input value={form.sampleFee ?? ''} onChange={(e) => set('sampleFee', e.target.value)} placeholder="打样费" className="w-20 rounded-lg border border-line bg-sand-s2 px-2 py-1.5 text-xs outline-none focus:border-brand" />
        <input value={form.toolingFee ?? ''} onChange={(e) => set('toolingFee', e.target.value)} placeholder="模具费" className="w-20 rounded-lg border border-line bg-sand-s2 px-2 py-1.5 text-xs outline-none focus:border-brand" />
        <input value={form.leadDays ?? ''} onChange={(e) => set('leadDays', e.target.value)} placeholder="交期" className="w-16 rounded-lg border border-line bg-sand-s2 px-2 py-1.5 text-xs outline-none focus:border-brand" />
        <button
          type="button"
          onClick={submit}
          disabled={!canSubmit}
          className="rounded-full border border-brand/40 px-4 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-60"
        >
          记录报价
        </button>
        {suppliers.length === 0 ? <p className="w-full text-xs text-ink-faint">还没有供应商,先去 <a href="/catalog" className="text-brand">供应链库</a> 添加。</p> : null}
        {message ? <p className={error ? 'w-full text-xs text-red-600' : 'w-full text-xs text-brand'}>{message}</p> : null}
        </div>
       </Collapsible>
      </div>
    </div>
  )
}
