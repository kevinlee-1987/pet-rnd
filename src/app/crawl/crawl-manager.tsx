'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

interface Task {
  id: string
  domain: string
  status: 'pending' | 'running' | 'done' | 'failed'
  productCount: number
  message: string | null
  updatedAt: string
}

const STATUS: Record<Task['status'], { label: string; cls: string }> = {
  pending: { label: '待抓取', cls: 'bg-sand-chip text-ink-dim' },
  running: { label: '抓取中…', cls: 'bg-amber-100 text-amber-700' },
  done: { label: '完成', cls: 'bg-brand-soft text-brand' },
  failed: { label: '失败', cls: 'bg-[#fef0ef] text-[#c5372c]' },
}

export function CrawlManager() {
  const [text, setText] = useState('')
  const [tasks, setTasks] = useState<Task[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [undo, setUndo] = useState<{ id: string; domain: string } | null>(null)
  const [showBin, setShowBin] = useState(false)
  const [binTasks, setBinTasks] = useState<Task[]>([])
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/crawl/tasks')
      const d = (await r.json()) as { ok: boolean; data?: { tasks: Task[] } }
      if (d.ok && d.data) setTasks(d.data.tasks)
    } catch { /* ignore */ }
  }, [])

  useEffect(() => {
    // load 为异步(setState 在 await 之后),非同步 setState;规则误报。
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
    timer.current = setInterval(() => { void load() }, 4000) // 实时刷新,看扩展跑的进度
    return () => { if (timer.current) clearInterval(timer.current) }
  }, [load])

  async function create() {
    setBusy(true)
    setMsg('')
    try {
      const r = await fetch('/api/crawl/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      const d = (await r.json()) as { ok: boolean; data?: { parsed: number; created: number; skippedCrawled: number }; error?: { message: string } }
      if (!r.ok || !d.ok) throw new Error(d.error?.message ?? '创建失败')
      const skip = d.data!.skippedCrawled ? `,跳过已入库 ${d.data!.skippedCrawled} 个` : ''
      setMsg(`解析出 ${d.data!.parsed} 个域名,新建 ${d.data!.created} 个任务${skip}`)
      setText('')
      await load()
    } catch (e) {
      setMsg(e instanceof Error ? e.message : '创建失败')
    } finally {
      setBusy(false)
    }
  }

  const loadBin = useCallback(async () => {
    try {
      const r = await fetch('/api/crawl/tasks?deleted=true')
      const d = (await r.json()) as { ok: boolean; data?: { tasks: Task[] } }
      if (d.ok && d.data) setBinTasks(d.data.tasks)
    } catch { /* ignore */ }
  }, [])

  async function remove(id: string, domain: string) {
    // 软删:乐观移除 + 提供撤销(不再弹确认,删错可一键撤回)。
    setTasks((prev) => prev.filter((t) => t.id !== id))
    setUndo({ id, domain })
    setTimeout(() => setUndo((u) => (u?.id === id ? null : u)), 8000)
    try {
      const r = await fetch(`/api/crawl/tasks/${id}`, { method: 'DELETE' })
      if (!r.ok) throw new Error()
      if (showBin) void loadBin()
    } catch {
      await load()
    }
  }

  async function restore(id: string) {
    try {
      const r = await fetch(`/api/crawl/tasks/${id}/restore`, { method: 'POST' })
      if (!r.ok) throw new Error()
    } finally {
      setUndo((u) => (u?.id === id ? null : u))
      await Promise.all([load(), showBin ? loadBin() : Promise.resolve()])
    }
  }

  const counts = tasks.reduce(
    (a, t) => { a[t.status] += 1; return a },
    { pending: 0, running: 0, done: 0, failed: 0 } as Record<Task['status'], number>,
  )
  const totalProducts = tasks.reduce((a, t) => a + t.productCount, 0)

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,380px)_1fr]">
      {/* 粘贴创建 */}
      <section className="rounded-2xl border border-line bg-sand-surface p-5 shadow-card">
        <h2 className="font-semibold">粘贴域名,拆成抓取任务</h2>
        <p className="mt-1 text-xs leading-5 text-ink-faint">
          支持整段粘贴(可带地区前缀,如「美国  worldwise.com」),自动抽取域名去重。任务由浏览器扩展逐站领取抓取。
        </p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={10}
          placeholder={'美国    worldwise.com\n日本    irisohyama.co.jp\nbebedeco.co.kr\n…'}
          className="mt-3 w-full rounded-xl border border-line-strong bg-sand px-3 py-2 font-mono text-xs outline-none focus:border-brand"
        />
        <button
          onClick={create}
          disabled={busy || !text.trim()}
          className="mt-3 rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-ink disabled:opacity-50"
        >
          {busy ? '创建中…' : '创建抓取任务'}
        </button>
        {msg ? <p className="mt-2 text-xs text-ink-dim">{msg}</p> : null}
        <p className="mt-4 rounded-lg bg-sand-s2 p-2.5 text-[11px] leading-relaxed text-ink-faint">
          在 <b className="text-ink-dim">PetR&amp;D Collector</b> 扩展里点「跑抓取任务」,它会自动领取这些任务、逐站开页抓取入库、回写状态。封 bot 的站(日本大牌/Cafe24)在你真实浏览器里能正常打开,所以扩展抓得到。
        </p>
      </section>

      {/* 任务列表 */}
      <section>
        <div className="mb-3 flex flex-wrap items-center gap-2 text-[13px]">
          <span className="font-semibold">任务 · {tasks.length}</span>
          <span className="rounded-full bg-sand-chip px-2.5 py-0.5 text-ink-dim">待抓 {counts.pending}</span>
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-700">抓取中 {counts.running}</span>
          <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-brand">完成 {counts.done}</span>
          {counts.failed > 0 ? <span className="rounded-full bg-[#fef0ef] px-2.5 py-0.5 text-[#c5372c]">失败 {counts.failed}</span> : null}
          {totalProducts > 0 ? <span className="ml-auto text-ink-faint">累计入库 <b className="text-brand">{totalProducts}</b> 款</span> : null}
          <button
            type="button"
            onClick={() => { const n = !showBin; setShowBin(n); if (n) void loadBin() }}
            className={'rounded-full border px-2.5 py-0.5 text-[12px] transition ' + (showBin ? 'border-brand bg-brand-soft text-brand' : 'border-line-strong text-ink-dim hover:border-brand hover:text-brand') + (totalProducts > 0 ? '' : ' ml-auto')}
          >
            {showBin ? '← 返回任务' : '回收站'}
          </button>
        </div>

        {undo ? (
          <div className="mb-2 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-[13px] text-amber-800">
            <span>已删除 <span className="font-mono">{undo.domain}</span></span>
            <button type="button" onClick={() => restore(undo.id)} className="rounded-full bg-amber-600 px-3 py-1 text-[12px] font-semibold text-white hover:bg-amber-700">撤销</button>
          </div>
        ) : null}

        {showBin ? (
          <div className="grid gap-1.5">
            {binTasks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line-strong p-8 text-center text-sm text-ink-dim">回收站是空的。</div>
            ) : binTasks.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-sand-s2 px-3.5 py-2.5">
                <span className="truncate font-mono text-sm text-ink-dim">{t.domain}</span>
                <button type="button" onClick={() => restore(t.id)} className="shrink-0 rounded-full border border-line-strong px-3 py-1 text-[11px] font-semibold text-ink-dim hover:border-brand hover:text-brand">恢复</button>
              </div>
            ))}
          </div>
        ) : (
        <div className="grid gap-1.5">
          {tasks.map((t) => (
            <div key={t.id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-sand-surface px-3.5 py-2.5 shadow-card">
              <div className="min-w-0">
                <span className="font-mono text-sm text-ink">{t.domain}</span>
                {t.message ? <span className="ml-2 truncate text-[11px] text-ink-faint">{t.message}</span> : null}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {t.status === 'done' && t.productCount > 0 ? <span className="font-mono text-xs text-ink-dim">{t.productCount} 款</span> : null}
                <span className={'rounded-full px-2.5 py-0.5 text-[11px] font-medium ' + STATUS[t.status].cls}>{STATUS[t.status].label}</span>
                <button
                  onClick={() => remove(t.id, t.domain)}
                  aria-label={`删除 ${t.domain}`}
                  title="删除任务(死域名/重复域名)"
                  className="grid h-6 w-6 place-items-center rounded-md text-ink-faint transition hover:bg-[#fef0ef] hover:text-[#c5372c]"
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
          {tasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line-strong p-10 text-center text-sm text-ink-dim">
              还没有任务。左侧粘贴域名创建。
            </div>
          ) : null}
        </div>
        )}
      </section>
    </div>
  )
}
