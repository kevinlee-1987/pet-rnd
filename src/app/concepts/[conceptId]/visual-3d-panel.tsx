'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { AI_3D_CONCEPT_NOTICE } from '@/modules/visual-3d/domain/asset-classification'

interface Render {
  angle: string
  storageKey: string
  mimeType: string
}

interface MaterialPreset {
  name: string
  finish: string
  color: string
}

interface Visual {
  id: string
  status: string
  prompt: string
  selected: boolean
  model: string | null
  cost: string | null
  currency: string | null
  renders: Render[]
  materialPresets: MaterialPreset[]
  error: string | null
}

interface Visual3DPanelProps {
  conceptVersionId: string
  visuals: Visual[]
}

const statusLabels: Record<string, string> = {
  QUEUED: '排队中',
  GENERATING: '生成中',
  READY: '就绪',
  FAILED: '失败',
}

export function Visual3DPanel({ conceptVersionId, visuals }: Visual3DPanelProps) {
  const router = useRouter()
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)

  async function generate() {
    setBusy(true)
    setMessage('')
    setError(false)
    try {
      const response = await fetch('/api/visual-3d', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conceptVersionId, prompt }),
      })
      const payload = (await response.json()) as { ok: boolean; error?: { message: string } }
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message ?? '入队失败')
      setPrompt('')
      setMessage('已入队，稍后点「刷新」查看渲染结果')
      router.refresh()
    } catch (err) {
      setError(true)
      setMessage(err instanceof Error ? err.message : '入队失败')
    } finally {
      setBusy(false)
    }
  }

  async function select(visualId: string) {
    setBusy(true)
    setMessage('')
    setError(false)
    try {
      const response = await fetch(`/api/visual-3d/${visualId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ select: true }),
      })
      const payload = (await response.json()) as { ok: boolean; error?: { message: string } }
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message ?? '选中失败')
      router.refresh()
    } catch (err) {
      setError(true)
      setMessage(err instanceof Error ? err.message : '选中失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-sm font-semibold text-amber-800">AI 3D 视觉探索</h4>
        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] text-amber-700">
          {AI_3D_CONCEPT_NOTICE}
        </span>
      </div>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          className="w-full rounded-lg border border-line bg-sand-s2 px-3 py-2 text-xs outline-none transition focus:border-amber-300/60"
          placeholder="描述想看的造型/材质/视角，例如：哑光深灰、圆润提手、正侧俯多视角"
        />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={generate}
            disabled={busy || !prompt.trim()}
            className="rounded-full border border-amber-300 px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            生成
          </button>
          <button
            type="button"
            onClick={() => router.refresh()}
            disabled={busy}
            className="rounded-full border border-line px-3 py-1.5 text-xs text-ink-dim transition hover:border-amber-300 disabled:opacity-60"
          >
            刷新
          </button>
        </div>
      </div>
      {message ? (
        <p className={error ? 'mt-2 text-xs text-red-600' : 'mt-2 text-xs text-amber-700'}>{message}</p>
      ) : null}

      <div className="mt-4 grid gap-3">
        {visuals.map((visual) => (
          <div key={visual.id} className="rounded-lg border border-line bg-sand-s2 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-sand-chip px-2.5 py-0.5 text-[11px] text-ink-dim">
                  {statusLabels[visual.status] ?? visual.status}
                </span>
                {visual.selected ? (
                  <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] text-brand">
                    选中方向
                  </span>
                ) : null}
                {visual.model ? (
                  <span className="text-[11px] text-ink-faint">
                    {visual.model}
                    {visual.cost ? ` · ${visual.currency} ${visual.cost}` : ''}
                  </span>
                ) : null}
              </div>
              {visual.status === 'READY' && !visual.selected ? (
                <button
                  type="button"
                  onClick={() => select(visual.id)}
                  disabled={busy}
                  className="rounded-full border border-brand/40 px-3 py-1 text-[11px] font-semibold text-brand transition hover:bg-brand-soft disabled:opacity-60"
                >
                  设为选中
                </button>
              ) : null}
            </div>

            <p className="mt-2 text-xs text-ink-dim">{visual.prompt}</p>

            {visual.renders.length > 0 ? (
              <div className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                {visual.renders.map((render) => (
                  <figure key={render.angle} className="overflow-hidden rounded-lg border border-amber-200/70 bg-white/60">
                    {render.storageKey && /^https?:\/\//.test(render.storageKey) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={render.storageKey} alt={render.angle} loading="lazy" className="aspect-square w-full object-cover" />
                    ) : (
                      <div className="grid aspect-square w-full place-items-center bg-gradient-to-br from-amber-100 to-amber-50">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-6 w-6 text-amber-500/70">
                          <path d="M12 2 3 7v10l9 5 9-5V7z" /><path d="M3 7l9 5 9-5M12 12v10" />
                        </svg>
                      </div>
                    )}
                    <figcaption className="truncate px-1.5 py-1 text-center text-[10px] font-mono text-amber-800/80">{render.angle}</figcaption>
                  </figure>
                ))}
              </div>
            ) : null}

            {visual.materialPresets.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {visual.materialPresets.map((preset) => (
                  <span
                    key={preset.name}
                    className="flex items-center gap-1.5 rounded bg-sand-chip px-2 py-1 text-[11px] text-ink-dim"
                  >
                    <span
                      className="inline-block h-3 w-3 rounded-full border border-white/20"
                      style={{ backgroundColor: preset.color }}
                    />
                    {preset.finish}
                  </span>
                ))}
              </div>
            ) : null}

            {visual.error ? <p className="mt-2 text-xs text-red-600">{visual.error}</p> : null}
          </div>
        ))}
        {visuals.length === 0 ? (
          <p className="text-xs text-ink-faint">还没有 3D 视觉概念。输入提示词后点「生成」。</p>
        ) : null}
      </div>
    </div>
  )
}
