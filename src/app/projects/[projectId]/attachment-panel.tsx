'use client'

import { useRef, useState } from 'react'

export interface Attachment {
  assetId: string
  storageKey: string | null
  filename: string | null
  purpose: string
  rightsStatus: string
  createdAt: string
}

function sanitize(name: string): string {
  return name.replace(/[^\w.\-]+/g, '_').slice(0, 120)
}

export function AttachmentPanel({ projectId, initial }: { projectId: string; initial: Attachment[] }) {
  const [items, setItems] = useState<Attachment[]>(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState('')
  const inputRef = useRef<HTMLInputElement | null>(null)

  async function uploadOne(file: File): Promise<void> {
    // 1) 取预签名上传 URL
    const keySuffix = `project-attachments/${projectId}/${Date.now()}-${sanitize(file.name)}`
    const signRes = await fetch('/api/storage/upload-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keySuffix, contentType: file.type || 'application/octet-stream' }),
    })
    const signed = (await signRes.json()) as { ok: boolean; data?: { key: string; url: string }; error?: { message: string } }
    if (!signRes.ok || !signed.ok || !signed.data) throw new Error(signed.error?.message ?? '获取上传地址失败')

    // 2) 直传对象存储
    const put = await fetch(signed.data.url, {
      method: 'PUT',
      headers: { 'Content-Type': file.type || 'application/octet-stream' },
      body: file,
    })
    if (!put.ok) throw new Error(`直传失败 HTTP ${put.status}`)

    // 3) 登记 Asset + ProjectAsset
    const reg = await fetch(`/api/projects/${projectId}/assets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: signed.data.key, filename: file.name, contentType: file.type }),
    })
    const regData = (await reg.json()) as { ok: boolean; data?: { assetId: string }; error?: { message: string } }
    if (!reg.ok || !regData.ok || !regData.data) throw new Error(regData.error?.message ?? '登记附件失败')

    setItems((prev) => [
      { assetId: regData.data!.assetId, storageKey: signed.data!.key, filename: file.name, purpose: 'ENGINEERING_FILE', rightsStatus: 'USER_OWNED', createdAt: new Date().toISOString() },
      ...prev,
    ])
  }

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return
    setBusy(true)
    setError('')
    try {
      let done = 0
      for (const file of Array.from(files)) {
        setProgress(`上传中 ${done + 1}/${files.length}：${file.name}`)
        await uploadOne(file)
        done += 1
      }
      setProgress(`已上传 ${done} 个附件`)
    } catch (e) {
      setError(e instanceof Error ? e.message : '上传失败')
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
      setTimeout(() => setProgress(''), 2500)
    }
  }

  async function download(key: string | null, filename: string | null) {
    if (!key) return
    const res = await fetch(`/api/storage/download-url?key=${encodeURIComponent(key)}`)
    const data = (await res.json()) as { ok: boolean; data?: { url: string } }
    if (data.ok && data.data) window.open(data.data.url, '_blank', 'noopener')
    else setError('生成下载链接失败')
    void filename
  }

  return (
    <div className="rounded-2xl border border-line bg-sand-surface p-6 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">附件 · 工程文件 / 参考图</h2>
        <label className={'cursor-pointer rounded-full px-4 py-2 text-sm font-semibold transition ' + (busy ? 'bg-sand-s2 text-ink-faint' : 'bg-brand text-white hover:bg-brand-ink')}>
          {busy ? '上传中…' : '＋ 上传文件'}
          <input ref={inputRef} type="file" multiple disabled={busy} onChange={(e) => onFiles(e.target.files)} className="hidden" />
        </label>
      </div>
      <p className="mt-1 text-xs leading-5 text-ink-faint">
        经预签名 URL 直传对象存储(不经应用服务器),登记为 <span className="font-mono">USER_OWNED</span> 资产。支持多选批量上传。
      </p>

      {progress ? <p className="mt-2 text-xs text-brand">{progress}</p> : null}
      {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}

      {items.length > 0 ? (
        <ul className="mt-4 grid gap-2">
          {items.map((a) => (
            <li key={a.assetId} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-sand-s2 px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4 shrink-0 text-ink-faint">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" />
                </svg>
                <span className="truncate text-sm text-ink">{a.filename ?? a.assetId}</span>
                <span className="shrink-0 rounded-full bg-sand-surface px-2 py-0.5 text-[10px] font-medium text-ink-faint">{a.rightsStatus}</span>
              </div>
              <button type="button" onClick={() => download(a.storageKey, a.filename)} className="shrink-0 rounded-full border border-line-strong px-3 py-1 text-[11px] font-semibold text-ink-dim hover:border-brand hover:text-brand">
                下载
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-4 rounded-xl border border-dashed border-line-strong p-8 text-center text-sm text-ink-dim">
          还没有附件。点右上「上传文件」添加工程图纸、规格书、参考图等。
        </div>
      )}
    </div>
  )
}
