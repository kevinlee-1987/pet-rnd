'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

interface Hit {
  group: 'product' | 'opportunity' | 'concept' | 'project'
  id: string
  title: string
  subtitle?: string
  link: string
}

const GROUP_LABEL: Record<Hit['group'], string> = {
  product: '产品',
  opportunity: '机会',
  concept: '概念',
  project: '项目',
}

const NAV: Array<{ title: string; link: string }> = [
  { title: '发现台', link: '/discover' },
  { title: '全球产品库', link: '/library' },
  { title: '灵感板', link: '/inspiration-boards' },
  { title: '机会', link: '/opportunities' },
  { title: '概念设计', link: '/concepts' },
  { title: '开发项目', link: '/projects' },
  { title: '供应链库', link: '/catalog' },
  { title: '批量抓取', link: '/crawl' },
  { title: '审计日志', link: '/audit' },
  { title: '模型配置', link: '/settings/models' },
]

export function CommandPalette() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Hit[]>([])
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)

  // 全局快捷键 Cmd/Ctrl+K 开关。
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((v) => !v)
      } else if (e.key === 'Escape') {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    ;(window as unknown as { __openPalette?: () => void }).__openPalette = () => setOpen(true)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    // 打开/关闭时重置面板状态,属外部(快捷键/点击)触发的同步,非渲染派生。
    /* eslint-disable react-hooks/set-state-in-effect */
    if (open) {
      setActive(0)
      setTimeout(() => inputRef.current?.focus(), 20)
    } else {
      setQ('')
      setHits([])
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [open])

  // 防抖搜索。
  useEffect(() => {
    const term = q.trim()
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!term) { setHits([]); return }
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(term)}`)
        const d = (await r.json()) as { ok: boolean; data?: { hits: Hit[] } }
        if (d.ok && d.data) { setHits(d.data.hits); setActive(0) }
      } catch { /* ignore */ }
    }, 180)
    return () => clearTimeout(t)
  }, [q])

  const navHits = useMemo<Hit[]>(() => {
    const term = q.trim().toLowerCase()
    const list = term ? NAV.filter((n) => n.title.toLowerCase().includes(term)) : NAV
    return list.map((n) => ({ group: 'project', id: n.link, title: n.title, subtitle: '前往', link: n.link } as Hit))
  }, [q])

  // 组合:实体命中在前,导航在后。
  const all = useMemo<Hit[]>(() => [...hits, ...navHits], [hits, navHits])

  const go = useCallback((h: Hit | undefined) => {
    if (!h) return
    setOpen(false)
    router.push(h.link)
  }, [router])

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, all.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); go(all[active]) }
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 px-4 pt-[12vh] backdrop-blur-sm" onClick={() => setOpen(false)}>
      <div className="w-full max-w-[560px] overflow-hidden rounded-2xl border border-line bg-sand-surface shadow-lift" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4 text-ink-faint">
            <circle cx="11" cy="11" r="7" /><path d="m21 21-4-4" />
          </svg>
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="搜产品 / 机会 / 概念 / 项目,或跳转…"
            className="w-full bg-transparent text-sm outline-none placeholder:text-ink-faint"
          />
          <kbd className="rounded border border-line-strong px-1.5 py-0.5 font-mono text-[10px] text-ink-faint">Esc</kbd>
        </div>
        <div className="max-h-[52vh] overflow-y-auto py-1.5">
          {all.length === 0 ? (
            <p className="px-4 py-6 text-center text-[13px] text-ink-faint">{q.trim() ? '无匹配结果' : '输入关键词搜索,或选择下方快捷入口'}</p>
          ) : all.map((h, i) => (
            <button
              key={`${h.group}-${h.id}`}
              type="button"
              onMouseEnter={() => setActive(i)}
              onClick={() => go(h)}
              className={'flex w-full items-center gap-3 px-4 py-2 text-left transition ' + (i === active ? 'bg-brand-soft' : 'hover:bg-sand-s2')}
            >
              <span className={'shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] ' + (i === active ? 'bg-brand text-white' : 'bg-sand-chip text-ink-faint')}>
                {GROUP_LABEL[h.group]}
              </span>
              <span className="min-w-0 flex-1 truncate text-[13.5px] text-ink">{h.title}</span>
              {h.subtitle ? <span className="shrink-0 font-mono text-[11px] text-ink-faint">{h.subtitle}</span> : null}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
