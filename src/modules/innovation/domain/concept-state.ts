import { assertTransition } from '@/domain/shared/state-machine'

/**
 * 概念评审状态机，对齐 PRD §11：
 * DRAFT → EVALUATING → APPROVED | REJECTED → CONVERTED_TO_PROJECT
 * REJECTED 与 CONVERTED_TO_PROJECT 为终态；只有 APPROVED 概念可转为开发项目。
 */
export const conceptStatuses = [
  'DRAFT',
  'EVALUATING',
  'APPROVED',
  'REJECTED',
  'CONVERTED_TO_PROJECT',
] as const

export type ConceptStatus = (typeof conceptStatuses)[number]

const transitions: Readonly<Record<ConceptStatus, readonly ConceptStatus[]>> = {
  DRAFT: ['EVALUATING', 'REJECTED'],
  EVALUATING: ['APPROVED', 'REJECTED', 'DRAFT'],
  APPROVED: ['CONVERTED_TO_PROJECT', 'REJECTED'],
  REJECTED: [],
  CONVERTED_TO_PROJECT: [],
}

export function isConceptStatus(value: string): value is ConceptStatus {
  return (conceptStatuses as readonly string[]).includes(value)
}

export function assertConceptTransition(from: ConceptStatus, to: ConceptStatus): void {
  assertTransition(transitions, from, to)
}

export function allowedConceptTransitions(from: ConceptStatus): readonly ConceptStatus[] {
  return transitions[from]
}
