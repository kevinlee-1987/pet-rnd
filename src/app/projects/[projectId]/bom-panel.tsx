'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

interface BomLine {
  id: string
  itemType: string
  name: string
  quantity: string
  unit: string
  unitCost: string | null
  wasteRate: string | null
  lineCost: string
}

interface Bom {
  id: string
  version: number
  status: string
  totalCost: string | null
  currency: string | null
  lines: BomLine[]
}

interface BomPanelProps {
  projectId: string
  boms: Bom[]
}

const statusLabels: Record<string, string> = { DRAFT: '草稿', FROZEN: '已冻结', SUPERSEDED: '已被取代' }
const itemTypes = [
  { value: 'MATERIAL', label: '材料' },
  { value: 'COMPONENT', label: '配件' },
  { value: 'PROCESS', label: '工艺' },
  { value: 'CUSTOM', label: '自由项' },
]

export function BomPanel({ projectId, boms }: BomPanelProps) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)
  const [line, setLine] = useState<Record<string, string>>({ itemType: 'MATERIAL', unit: '件' })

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

  function setField(key: string, value: string) {
    setLine((prev) => ({ ...prev, [key]: value }))
  }

  async function addLine(bomId: string) {
    await call(`/api/boms/${bomId}/lines`, 'POST', {
      itemType: line.itemType,
      itemId: line.itemId || undefined,
      name: line.name || undefined,
      quantity: line.quantity,
      unit: line.unit || '件',
      unitCost: line.unitCost || undefined,
      wasteRate: line.wasteRate || undefined,
    }, '已加行')
    setLine({ itemType: line.itemType, unit: '件' })
  }

  return (
    <div className="rounded-2xl border border-line bg-sand-surface p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">BOM 与成本</h2>
        <button
          type="button"
          disabled={busy}
          onClick={() => call(`/api/projects/${projectId}/boms`, 'POST', {}, '已新建 BOM 版本')}
          className="rounded-full border border-brand/40 px-4 py-2 text-xs font-semibold text-brand transition hover:bg-brand-soft disabled:opacity-60"
        >
          新建 BOM 版本
        </button>
      </div>
      <p className="mt-1 text-xs leading-5 text-ink-faint">
        行成本 = 数量 × 单价 × (1 + 损耗率)；引用材料/配件可带出单价。冻结后不可改，冻结新版本自动取代旧冻结。
      </p>
      {message ? <p className={error ? 'mt-2 text-xs text-red-600' : 'mt-2 text-xs text-brand'}>{message}</p> : null}

      <div className="mt-5 grid gap-4">
        {boms.map((bom) => (
          <div key={bom.id} className="rounded-xl border border-line bg-sand-s2 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-medium">BOM v{bom.version}</span>
                <span
                  className={
                    bom.status === 'FROZEN'
                      ? 'rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] text-brand'
                      : bom.status === 'SUPERSEDED'
                        ? 'rounded-full bg-sand-chip px-2.5 py-0.5 text-[11px] text-ink-dim'
                        : 'rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] text-amber-700'
                  }
                >
                  {statusLabels[bom.status] ?? bom.status}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-sm text-brand">
                  {bom.currency} {bom.totalCost ?? '0'}
                </span>
                {bom.status === 'DRAFT' && bom.lines.length > 0 ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => call(`/api/boms/${bom.id}`, 'PATCH', { freeze: true }, '已冻结 BOM')}
                    className="rounded-full bg-brand px-4 py-1.5 text-[11px] font-semibold text-white transition hover:bg-brand-ink disabled:opacity-60"
                  >
                    ✓ 冻结此 BOM（推进）
                  </button>
                ) : null}
              </div>
            </div>

            {bom.lines.length > 0 ? (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead className="text-ink-faint">
                    <tr>
                      <th className="py-1 font-normal">物料</th>
                      <th className="py-1 font-normal">数量</th>
                      <th className="py-1 font-normal">单价</th>
                      <th className="py-1 font-normal">损耗</th>
                      <th className="py-1 text-right font-normal">行成本</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {bom.lines.map((l) => (
                      <tr key={l.id}>
                        <td className="py-1.5">{l.name} <span className="text-ink-faint">({l.itemType})</span></td>
                        <td className="py-1.5 font-mono">{l.quantity} {l.unit}</td>
                        <td className="py-1.5 font-mono">{l.unitCost ?? '—'}</td>
                        <td className="py-1.5 font-mono">{l.wasteRate ?? '—'}</td>
                        <td className="py-1.5 text-right font-mono text-brand">{l.lineCost}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-2 text-xs text-ink-faint">暂无行。</p>
            )}

            {bom.status === 'DRAFT' ? (
              <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
                <select
                  value={line.itemType}
                  onChange={(e) => setField('itemType', e.target.value)}
                  className="rounded-lg border border-line bg-sand-s2 px-2 py-1.5 text-xs outline-none focus:border-brand"
                >
                  {itemTypes.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
                <input value={line.name ?? ''} onChange={(e) => setField('name', e.target.value)} placeholder="名称" className="w-28 rounded-lg border border-line bg-sand-s2 px-2 py-1.5 text-xs outline-none focus:border-brand" />
                <input value={line.quantity ?? ''} onChange={(e) => setField('quantity', e.target.value)} placeholder="数量" className="w-16 rounded-lg border border-line bg-sand-s2 px-2 py-1.5 text-xs outline-none focus:border-brand" />
                <input value={line.unit ?? ''} onChange={(e) => setField('unit', e.target.value)} placeholder="单位" className="w-14 rounded-lg border border-line bg-sand-s2 px-2 py-1.5 text-xs outline-none focus:border-brand" />
                <input value={line.unitCost ?? ''} onChange={(e) => setField('unitCost', e.target.value)} placeholder="单价" className="w-16 rounded-lg border border-line bg-sand-s2 px-2 py-1.5 text-xs outline-none focus:border-brand" />
                <input value={line.wasteRate ?? ''} onChange={(e) => setField('wasteRate', e.target.value)} placeholder="损耗" className="w-14 rounded-lg border border-line bg-sand-s2 px-2 py-1.5 text-xs outline-none focus:border-brand" />
                <button
                  type="button"
                  disabled={busy || !line.quantity}
                  onClick={() => addLine(bom.id)}
                  className="rounded-full border border-brand/40 px-3 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand-soft disabled:opacity-60"
                >
                  加行
                </button>
              </div>
            ) : null}
          </div>
        ))}
        {boms.length === 0 ? <p className="text-xs text-ink-faint">还没有 BOM。点「新建 BOM 版本」开始。</p> : null}
      </div>
    </div>
  )
}
