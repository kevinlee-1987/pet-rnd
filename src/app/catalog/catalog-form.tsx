'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

interface Field {
  key: string
  label: string
  placeholder?: string
}

interface CatalogFormProps {
  endpoint: string
  fields: Field[]
}

export function CatalogForm({ endpoint, fields }: CatalogFormProps) {
  const router = useRouter()
  const [values, setValues] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)

  function set(key: string, value: string) {
    setValues((prev) => ({ ...prev, [key]: value }))
  }

  async function submit() {
    setBusy(true)
    setMessage('')
    setError(false)
    try {
      const body: Record<string, string> = {}
      for (const field of fields) {
        const v = values[field.key]?.trim()
        if (v) body[field.key] = v
      }
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const payload = (await response.json()) as { ok: boolean; error?: { message: string } }
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message ?? '创建失败')
      setValues({})
      setMessage('已添加')
      router.refresh()
    } catch (err) {
      setError(true)
      setMessage(err instanceof Error ? err.message : '创建失败')
    } finally {
      setBusy(false)
    }
  }

  // 必填:code / name / category（存在才要求;供应商无 category 只需 code/name）。
  const requiredKeys = ['code', 'name', 'category'].filter((key) => fields.some((field) => field.key === key))
  const required = requiredKeys.every((key) => values[key]?.trim())

  return (
    <div className="mt-3 flex flex-wrap items-end gap-2">
      {fields.map((field) => (
        <input
          key={field.key}
          value={values[field.key] ?? ''}
          onChange={(event) => set(field.key, event.target.value)}
          placeholder={field.placeholder ?? field.label}
          className="min-w-[120px] flex-1 rounded-lg border border-line-strong bg-sand-s2 px-3 py-2 text-xs text-ink outline-none transition focus:border-brand"
        />
      ))}
      <button
        type="button"
        onClick={submit}
        disabled={busy || !required}
        className="rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-ink disabled:cursor-not-allowed disabled:opacity-60"
      >
        添加
      </button>
      {message ? <p className={error ? 'w-full text-xs text-red-600' : 'w-full text-xs text-brand'}>{message}</p> : null}
    </div>
  )
}
