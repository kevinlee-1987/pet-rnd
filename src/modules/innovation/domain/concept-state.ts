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

/** happy-path 主链:评审通过前的常规推进顺序。 */
const HAPPY_PATH: readonly ConceptStatus[] = ['DRAFT', 'EVALUATING', 'APPROVED']

/** 从 from 沿 happy-path 到 to 的中间态序列(含 to);不可达返回 []。供「一键推进」用。 */
export function conceptHappyPath(from: ConceptStatus, to: ConceptStatus): ConceptStatus[] {
  const fi = HAPPY_PATH.indexOf(from)
  const ti = HAPPY_PATH.indexOf(to)
  if (fi < 0 || ti < 0 || ti <= fi) return []
  return HAPPY_PATH.slice(fi + 1, ti + 1)
}
