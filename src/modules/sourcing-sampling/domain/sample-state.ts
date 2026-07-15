import { assertTransition } from '@/domain/shared/state-machine'

/**
 * 样品状态机，对齐 PRD §11：
 * REQUESTED → IN_PRODUCTION → RECEIVED → UNDER_REVIEW → APPROVED | REVISION_REQUIRED | REJECTED
 * REVISION_REQUIRED 可返工回到 IN_PRODUCTION；APPROVED / REJECTED 为终态。
 */
export const sampleStatuses = [
  'REQUESTED',
  'IN_PRODUCTION',
  'RECEIVED',
  'UNDER_REVIEW',
  'APPROVED',
  'REVISION_REQUIRED',
  'REJECTED',
] as const

export type SampleStatus = (typeof sampleStatuses)[number]

const transitions: Readonly<Record<SampleStatus, readonly SampleStatus[]>> = {
  REQUESTED: ['IN_PRODUCTION', 'REJECTED'],
  IN_PRODUCTION: ['RECEIVED', 'REJECTED'],
  RECEIVED: ['UNDER_REVIEW', 'REJECTED'],
  UNDER_REVIEW: ['APPROVED', 'REVISION_REQUIRED', 'REJECTED'],
  APPROVED: [],
  REVISION_REQUIRED: ['IN_PRODUCTION'],
  REJECTED: [],
}

export function isSampleStatus(value: string): value is SampleStatus {
  return (sampleStatuses as readonly string[]).includes(value)
}

export function assertSampleTransition(from: SampleStatus, to: SampleStatus): void {
  assertTransition(transitions, from, to)
}

export function allowedSampleTransitions(from: SampleStatus): readonly SampleStatus[] {
  return transitions[from]
}
