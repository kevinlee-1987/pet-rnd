'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

interface ConceptImage {
  assetId: string
  storageKey: string | null
  rightsStatus: string
  model: string | null
}

interface ConceptImagePanelProps {
  conceptVersionId: string
  images: ConceptImage[]
}

export function ConceptImagePanel({ conceptVersionId, images }: ConceptImagePanelProps) {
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
      const response = await fetch('/api/concept-images', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conceptVersionId, prompt }),
      })
      const payload = (await response.json()) as { ok: boolean; error?: { message: string } }
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message ?? '入队失败')
      setPrompt('')
      setMessage('已入队，稍后点「刷新」查看概念图')
      router.refresh()
    } catch (err) {
      setError(true)
      setMessage(err instanceof Error ? err.message : '入队失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-4 rounded-xl border border-line bg-sand-s2 p-4">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-sm font-semibold text-ink">AI 概念图（2D）</h4>
        <span className="rounded-full bg-sand-chip px-2.5 py-1 text-[11px] text-ink-dim">
          AI 生成 · 可编辑建议，非工程/法律结论
        </span>
      </div>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          className="w-full rounded-lg border border-line bg-sand-s2 px-3 py-2 text-xs outline-none transition focus:border-brand"
          placeholder="生图提示词，例如：圆润宠物包、柔性面料、亲和配色"
        />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={generate}
            disabled={busy || !prompt.trim()}
            className="rounded-full border border-brand/40 px-3 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-60"
          >
            生成概念图
          </button>
          <button
            type="button"
            onClick={() => router.refresh()}
            disabled={busy}
            className="rounded-full border border-line px-3 py-1.5 text-xs text-ink-dim transition hover:border-brand/40 disabled:opacity-60"
          >
            刷新
          </button>
        </div>
      </div>
      {message ? (
        <p className={error ? 'mt-2 text-xs text-red-600' : 'mt-2 text-xs text-brand'}>{message}</p>
      ) : null}

      {images.length > 0 ? (
        <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
          {images.map((image) => (
            <figure key={image.assetId} className="overflow-hidden rounded-xl border border-line bg-sand-surface shadow-card">
              {image.storageKey && /^https?:\/\//.test(image.storageKey) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image.storageKey} alt="AI 概念图" loading="lazy" className="aspect-square w-full bg-sand-s2 object-cover" />
              ) : (
                <div className="grid aspect-square w-full place-items-center bg-gradient-to-br from-sand-chip to-brand-soft">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-8 w-8 text-brand/60">
                    <rect x="3" y="3" width="18" height="18" rx="2.5" /><circle cx="8.5" cy="8.5" r="1.6" /><path d="m21 15-5-5L5 21" />
                  </svg>
                </div>
              )}
              <figcaption className="flex items-center justify-between gap-1 px-2 py-1.5">
                <span className="rounded bg-brand-soft px-1.5 py-0.5 text-[10px] font-medium text-brand">{image.rightsStatus}</span>
                {image.model ? <span className="truncate font-mono text-[10px] text-ink-faint">{image.model}</span> : null}
              </figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-xs text-ink-faint">还没有概念图。输入提示词后点「生成概念图」。</p>
      )}
    </div>
  )
}
