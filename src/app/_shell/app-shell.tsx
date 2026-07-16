import Link from 'next/link'
import type { ReactNode } from 'react'
import { NotificationBell } from './notification-bell'

export type NavKey =
  | 'discover' | 'crawl' | 'library' | 'boards'
  | 'opportunities' | 'concepts' | 'projects' | 'catalog'
  | 'models' | 'audit'

interface NavItem { key: NavKey; label: string; href: string }

const workspace: NavItem[] = [
  { key: 'discover', label: '发现台', href: '/discover' },
  { key: 'crawl', label: '批量抓取', href: '/crawl' },
  { key: 'library', label: '全球产品库', href: '/library' },
  { key: 'boards', label: '灵感板', href: '/inspiration-boards' },
]
const pipeline: NavItem[] = [
  { key: 'opportunities', label: '机会 · 提炼方向', href: '/opportunities' },
  { key: 'concepts', label: '概念设计', href: '/concepts' },
  { key: 'projects', label: '开发项目', href: '/projects' },
  { key: 'catalog', label: '供应链库', href: '/catalog' },
]
const system: NavItem[] = [
  { key: 'models', label: '模型配置', href: '/settings/models' },
  { key: 'audit', label: '审计日志', href: '/audit' },
]

// active → 向导步骤(1..4);0 表示不在向导内(如系统设置)。
const STEP_OF: Record<NavKey, number> = {
  discover: 1, crawl: 1, library: 1, boards: 1,
  opportunities: 2, concepts: 3, projects: 4, catalog: 4,
  models: 0, audit: 0,
}
const wizard = [
  { n: 1, label: '发现灵感' },
  { n: 2, label: '提炼方向' },
  { n: 3, label: '概念设计' },
  { n: 4, label: '开发资料' },
]

function icon(key: NavKey): ReactNode {
  const p: Record<string, ReactNode> = {
    discover: <><circle cx="11" cy="11" r="7" /><path d="m21 21-4-4" /></>,
    crawl: <><path d="M4 6h16M4 12h10M4 18h7" /><path d="m15 15 3 3 4-5" /></>,
    library: <><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>,
    boards: <path d="M4 5h16M4 12h10M4 19h7" />,
    opportunities: <><path d="M12 3v18" /><path d="m6 9 6-6 6 6" /></>,
    concepts: <><circle cx="12" cy="12" r="9" /><path d="M12 7v10M7 12h10" /></>,
    projects: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18" /></>,
    catalog: <><path d="M4 7h16M4 12h16M4 17h10" /></>,
    models: <><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" /></>,
    audit: <><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" /><rect x="9" y="3" width="6" height="4" rx="1" /><path d="M9 12h6M9 16h4" /></>,
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-[17px] w-[17px]">
      {p[key]}
    </svg>
  )
}

function NavLink({ item, active }: { item: NavItem; active: NavKey }) {
  return (
    <Link
      href={item.href}
      className={
        'flex items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-sm transition ' +
        (item.key === active ? 'bg-brand-soft font-semibold text-brand' : 'text-ink-dim hover:bg-sand-s2 hover:text-ink')
      }
    >
      {icon(item.key)}
      {item.label}
    </Link>
  )
}

export function AppShell({ active, children }: { active: NavKey; children: ReactNode }) {
  const currentStep = STEP_OF[active]
  return (
    <div className="min-h-screen bg-sand font-sans text-ink">
      <div className="grid grid-cols-1 md:grid-cols-[232px_1fr]">
        <aside className="sticky top-0 hidden h-screen flex-col gap-6 overflow-y-auto border-r border-line bg-sand-surface p-5 md:flex">
          <Link href="/" className="flex items-center gap-2.5 text-[17px] font-bold tracking-tight">
            <span className="grid h-[26px] w-[26px] place-items-center rounded-lg bg-brand text-[15px] text-white">🐾</span>
            PetR&amp;D
          </Link>

          <nav className="flex flex-col gap-1">
            <p className="mb-2 ml-2 font-mono text-[11px] uppercase tracking-[0.14em] text-ink-faint">工作台</p>
            {workspace.map((item) => <NavLink key={item.key} item={item} active={active} />)}
          </nav>

          <nav className="flex flex-col gap-1">
            <p className="mb-2 ml-2 font-mono text-[11px] uppercase tracking-[0.14em] text-ink-faint">开发向导</p>
            {pipeline.map((item) => <NavLink key={item.key} item={item} active={active} />)}
          </nav>

          <nav className="flex flex-col gap-1">
            <p className="mb-2 ml-2 font-mono text-[11px] uppercase tracking-[0.14em] text-ink-faint">系统</p>
            {system.map((item) => <NavLink key={item.key} item={item} active={active} />)}
          </nav>

          <div className="mt-auto border-t border-line pt-4">
            <p className="mb-2.5 font-mono text-[11px] uppercase tracking-[0.14em] text-ink-faint">新品开发向导</p>
            {wizard.map((step) => {
              const state = step.n < currentStep ? 'done' : step.n === currentStep ? 'cur' : 'todo'
              return (
                <div key={step.n} className={'flex items-center gap-2.5 py-1 text-[12.5px] ' + (state === 'cur' ? 'font-semibold text-ink' : state === 'done' ? 'text-ink-dim' : 'text-ink-faint')}>
                  <span className={'grid h-[18px] w-[18px] place-items-center rounded-full border font-mono text-[10px] ' + (state === 'done' ? 'border-brand bg-brand text-white' : state === 'cur' ? 'border-brand text-brand' : 'border-line-strong')}>
                    {step.n}
                  </span>
                  {step.label}
                </div>
              )
            })}
          </div>
        </aside>

        <main className="min-w-0">
          <div className="sticky top-0 z-10 flex items-center gap-3.5 border-b border-line bg-sand/80 px-4 py-3 backdrop-blur md:px-7">
            <Link href="/" className="flex items-center gap-2 font-bold md:hidden">
              <span className="grid h-6 w-6 place-items-center rounded-md bg-brand text-white">🐾</span>
            </Link>
            <Link href="/library" className="flex flex-1 items-center gap-2.5 rounded-xl border border-line-strong bg-sand-surface px-3.5 py-2.5 shadow-card">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-[17px] w-[17px] text-ink-faint">
                <circle cx="11" cy="11" r="7" /><path d="m21 21-4-4" />
              </svg>
              <span className="text-sm text-ink-faint">搜索产品库,或用自然语言描述想找的方向…</span>
            </Link>
            <NotificationBell />
          </div>
          {children}
        </main>
      </div>
    </div>
  )
}
