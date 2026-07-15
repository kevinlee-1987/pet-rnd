import Link from 'next/link'
import { notFound } from 'next/navigation'
import { prisma } from '@/infrastructure/prisma/client'
import { PrismaInspirationBoardRepository } from '@/modules/intelligence/infrastructure/prisma-inspiration-board-repository'
import { PrismaInspirationRepository } from '@/modules/intelligence/infrastructure/prisma-inspiration-repository'
import { tryGetPageAuthContext } from '../../api/_shared/auth'
import { SignInNotice } from '../../_shared/sign-in-notice'
import { AppShell } from '../../_shell/app-shell'
import { BoardItemsEditor } from './board-items-editor'

export const dynamic = 'force-dynamic'

export default async function InspirationBoardDetailPage({
  params,
}: {
  params: Promise<{ boardId: string }>
}) {
  const context = await tryGetPageAuthContext()
  if (!context) return <SignInNotice />

  const { boardId } = await params
  const boards = new PrismaInspirationBoardRepository(prisma)
  const board = await boards.getDetail(context.tenantId, boardId)
  if (!board) notFound()

  const allInspirations = await new PrismaInspirationRepository(prisma).listByTenant(context.tenantId, 100)
  const onBoard = new Set(board.items.map((item) => item.inspirationId))
  const available = allInspirations
    .filter((inspiration) => !onBoard.has(inspiration.id))
    .map((inspiration) => ({ id: inspiration.id, title: inspiration.title }))

  return (
    <AppShell active="boards">
      <div className="px-4 py-6 md:px-7 md:py-8">
        <Link href="/inspiration-boards" className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand">← 返回灵感板列表</Link>

        <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-brand">Inspiration board</p>
        <h1 className="mt-2 text-[clamp(22px,3vw,30px)] font-semibold tracking-tight">{board.name}</h1>
        {board.note ? <p className="mt-2 max-w-[62ch] text-sm leading-6 text-ink-dim">{board.note}</p> : null}
        <p className="mt-1.5 font-mono text-[12px] text-ink-faint">{board.items.length} 个灵感</p>

        <section className="mt-8">
          <BoardItemsEditor boardId={board.id} items={board.items} available={available} />
        </section>
      </div>
    </AppShell>
  )
}
