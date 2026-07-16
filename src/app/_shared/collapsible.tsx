'use client'

import { useState, type ReactNode } from 'react'

/** 可折叠区块。用于项目详情各阶段的「创建表单」:该阶段已有数据时默认折叠,减少整页高度与噪音。 */
export function Collapsible({
  title,
  defaultOpen = false,
  children,
}: {
  title: string
  defaultOpen?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="rounded-xl border border-line bg-sand-s2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-3.5 py-2.5 text-[13px] font-medium text-ink-dim transition hover:text-ink"
      >
        <span>{title}</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={'h-4 w-4 transition ' + (open ? 'rotate-180' : '')}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open ? <div className="border-t border-line px-3.5 pb-3.5 pt-3">{children}</div> : null}
    </div>
  )
}
