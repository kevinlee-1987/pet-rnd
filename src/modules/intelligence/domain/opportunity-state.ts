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

/** happy-path 主链:批准前的常规推进顺序(旁路 REJECTED/ON_HOLD 不在内)。 */
const HAPPY_PATH: readonly OpportunityStatus[] = ['DRAFT', 'RESEARCHING', 'READY_FOR_REVIEW', 'APPROVED']

/** 从 from 沿 happy-path 到 to 的中间态序列(含 to);不可达返回 []。供「一键推进」用。 */
export function opportunityHappyPath(from: OpportunityStatus, to: OpportunityStatus): OpportunityStatus[] {
  const fi = HAPPY_PATH.indexOf(from)
  const ti = HAPPY_PATH.indexOf(to)
  if (fi < 0 || ti < 0 || ti <= fi) return []
  return HAPPY_PATH.slice(fi + 1, ti + 1)
}
