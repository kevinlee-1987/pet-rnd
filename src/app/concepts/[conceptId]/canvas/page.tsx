import { notFound } from 'next/navigation'
import { prisma } from '@/infrastructure/prisma/client'
import { parseCanvasGraph } from '@/modules/innovation/domain/concept-canvas'
import { tryGetPageAuthContext } from '../../../api/_shared/auth'
import { SignInNotice } from '../../../_shared/sign-in-notice'
import { CanvasBoard } from './canvas-board'

export const dynamic = 'force-dynamic'

export default async function ConceptCanvasPage({ params }: { params: Promise<{ conceptId: string }> }) {
  const context = await tryGetPageAuthContext()
  if (!context) return <SignInNotice />

  const { conceptId } = await params
  const concept = await prisma.productConcept.findFirst({
    where: { id: conceptId, tenantId: context.tenantId },
    select: { id: true, title: true, status: true, canvas: { select: { graph: true } } },
  })
  if (!concept) notFound()

  return (
    <CanvasBoard
      conceptId={concept.id}
      conceptTitle={concept.title}
      conceptStatus={concept.status}
      initialGraph={parseCanvasGraph(concept.canvas?.graph)}
    />
  )
}
