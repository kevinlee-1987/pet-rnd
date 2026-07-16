'use client'

export function SearchTrigger() {
  return (
    <button
      type="button"
      onClick={() => (window as unknown as { __openPalette?: () => void }).__openPalette?.()}
      className="flex flex-1 items-center gap-2.5 rounded-xl border border-line-strong bg-sand-surface px-3.5 py-2.5 text-left shadow-card transition hover:border-brand/50"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-[17px] w-[17px] text-ink-faint">
        <circle cx="11" cy="11" r="7" /><path d="m21 21-4-4" />
      </svg>
      <span className="flex-1 text-sm text-ink-faint">搜产品 / 机会 / 概念 / 项目…</span>
      <kbd className="hidden rounded border border-line-strong px-1.5 py-0.5 font-mono text-[10px] text-ink-faint sm:inline">⌘K</kbd>
    </button>
  )
}
