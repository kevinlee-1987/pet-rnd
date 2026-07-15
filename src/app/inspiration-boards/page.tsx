import Link from 'next/link'
import { prisma } from '@/infrastructure/prisma/client'
import { PrismaInspirationBoardRepository } from '@/modules/intelligence/infrastructure/prisma-inspiration-board-repository'
import { tryGetPageAuthContext } from '../api/_shared/auth'
import { SignInNotice } from '../_shared/sign-in-notice'
import { AppShell } from '../_shell/app-shell'
import { BoardCreateForm } from './board-create-form'

export const dynamic = 'force-dynamic'

export default async function InspirationBoardsPage() {
  const context = await tryGetPageAuthContext()
  if (!context) return <SignInNotice />

  const boards = await new PrismaInspirationBoardRepository(prisma).list(context.tenantId, 50)

  return (
    <AppShell active="boards">
      <div className="px-4 py-6 md:px-7 md:py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-brand">Inspiration boards</p>
            <h1 className="mt-2 text-[clamp(24px,3.4vw,32px)] font-semibold tracking-tight">灵感板</h1>
            <p className="mt-2 max-w-[62ch] text-sm text-ink-dim">
              把多个灵感组织成方向板,供团队评审与提炼机会。灵感板只组织引用,不取得外部资产所有权。
            </p>
          </div>
          <Link href="/inspirations" className="rounded-full border border-line-strong px-4 py-2 text-sm text-ink-dim hover:border-brand hover:text-brand">查看灵感收藏</Link>
        </div>

        <BoardCreateForm />

        <div className="mt-8 grid gap-3">
          {boards.map((board) => (
            <Link
              key={board.id}
              href={`/inspiration-boards/${board.id}`}
              className="rounded-2xl border border-line bg-sand-surface p-5 shadow-card transition hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lift"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold tracking-tight">{board.name}</h2>
                  {board.note ? <p className="mt-1.5 text-sm leading-6 text-ink-dim">{board.note}</p> : null}
                </div>
                <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-medium text-brand">{board.itemCount} 个灵感</span>
              </div>
            </Link>
          ))}

          {boards.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line-strong p-12 text-center text-sm text-ink-dim">
              暂无灵感板。先在上方创建一个方向板。
            </div>
          ) : null}
        </div>
      </div>
    </AppShell>
  )
}
