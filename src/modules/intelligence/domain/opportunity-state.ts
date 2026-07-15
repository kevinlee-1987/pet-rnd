import { assertTransition } from '@/domain/shared/state-machine'

/**
 * 机会状态机，对齐 PRD §11：
 * DRAFT → RESEARCHING → READY_FOR_REVIEW → APPROVED | REJECTED | ON_HOLD
 * ON_HOLD 为旁路，可回到前序状态。APPROVED/REJECTED 为终态。
 */
export const opportunityStatuses = [
  'DRAFT',
  'RESEARCHING',
  'READY_FOR_REVIEW',
  'APPROVED',
  'REJECTED',
  'ON_HOLD',
] as const

export type OpportunityStatus = (typeof opportunityStatuses)[number]

const transitions: Readonly<Record<OpportunityStatus, readonly OpportunityStatus[]>> = {
  DRAFT: ['RESEARCHING', 'ON_HOLD'],
  RESEARCHING: ['READY_FOR_REVIEW', 'ON_HOLD'],
  READY_FOR_REVIEW: ['APPROVED', 'REJECTED', 'RESEARCHING', 'ON_HOLD'],
  APPROVED: [],
  REJECTED: [],
  ON_HOLD: ['DRAFT', 'RESEARCHING', 'READY_FOR_REVIEW'],
}

export function isOpportunityStatus(value: string): value is OpportunityStatus {
  return (opportunityStatuses as readonly string[]).includes(value)
}

export function assertOpportunityTransition(from: OpportunityStatus, to: OpportunityStatus): void {
  assertTransition(transitions, from, to)
}

export function allowedOpportunityTransitions(from: OpportunityStatus): readonly OpportunityStatus[] {
  return transitions[from]
}
