'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

export interface OnboardingStep {
  key: string
  label: string
  hint: string
  href: string
  cta: string
  done: boolean
}

const DISMISS_KEY = 'petrnd_onboarding_dismissed'

export function OnboardingChecklist({ steps }: { steps: OnboardingStep[] }) {
  const [dismissed, setDismissed] = useState(true) // 默认隐藏,挂载后按 localStorage 决定,避免闪烁
  const doneCount = steps.filter((s) => s.done).length
  const allDone = doneCount === steps.length

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDismissed(localStorage.getItem(DISMISS_KEY) === '1')
  }, [])

  function dismiss() {
    localStorage.setItem(DISMISS_KEY, '1')
    setDismissed(true)
  }

  // 全部完成或用户关闭后不再显示。
  if (dismissed || allDone) return null

  const nextStep = steps.find((s) => !s.done)

  return (
    <div className="mb-6 overflow-hidden rounded-2xl border border-brand/30 bg-brand-soft/50 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand/20 px-5 py-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-6 w-6 place-items-center rounded-lg bg-brand text-[13px] text-white">✦</span>
          <span className="text-sm font-semibold text-ink">上手引导 · {doneCount}/{steps.length} 完成</span>
        </div>
        <button type="button" onClick={dismiss} className="text-[12px] text-ink-faint hover:text-ink">不再显示</button>
      </div>

      <div className="grid gap-1.5 p-3 sm:grid-cols-2 lg:grid-cols-5">
        {steps.map((s, i) => (
          <div
            key={s.key}
            className={'rounded-xl border p-3 ' + (s.done ? 'border-brand/30 bg-sand-surface/70' : nextStep?.key === s.key ? 'border-brand bg-sand-surface' : 'border-line bg-sand-surface/60')}
          >
            <div className="flex items-center gap-2">
              <span className={'grid h-5 w-5 place-items-center rounded-full text-[11px] font-bold ' + (s.done ? 'bg-brand text-white' : 'border border-line-strong text-ink-faint')}>
                {s.done ? '✓' : i + 1}
              </span>
              <span className={'text-[13px] font-medium ' + (s.done ? 'text-ink-dim line-through' : 'text-ink')}>{s.label}</span>
            </div>
            <p className="mt-1.5 text-[11.5px] leading-4 text-ink-faint">{s.hint}</p>
            {!s.done ? (
              <Link href={s.href} className="mt-2 inline-block rounded-full bg-brand px-3 py-1 text-[11.5px] font-semibold text-white transition hover:bg-brand-ink">
                {s.cta} →
              </Link>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  )
}
