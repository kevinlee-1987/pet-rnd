import { assertTransition } from '@/domain/shared/state-machine'

export const projectStatuses = [
  'PLANNING', 'DESIGNING', 'SOURCING', 'SAMPLING', 'TESTING',
  'READY_FOR_PRODUCTION', 'PRODUCTION_READY', 'ON_HOLD', 'CANCELLED', 'CLOSED',
] as const

export type ProjectStatus = (typeof projectStatuses)[number]

const transitions: Readonly<Record<ProjectStatus, readonly ProjectStatus[]>> = {
  PLANNING: ['DESIGNING', 'ON_HOLD', 'CANCELLED'],
  DESIGNING: ['SOURCING', 'ON_HOLD', 'CANCELLED'],
  SOURCING: ['SAMPLING', 'ON_HOLD', 'CANCELLED'],
  SAMPLING: ['TESTING', 'ON_HOLD', 'CANCELLED'],
  TESTING: ['SAMPLING', 'READY_FOR_PRODUCTION', 'ON_HOLD', 'CANCELLED'],
  READY_FOR_PRODUCTION: ['PRODUCTION_READY', 'TESTING', 'ON_HOLD', 'CANCELLED'],
  PRODUCTION_READY: ['CLOSED', 'ON_HOLD'],
  ON_HOLD: ['PLANNING', 'DESIGNING', 'SOURCING', 'SAMPLING', 'TESTING', 'READY_FOR_PRODUCTION', 'CANCELLED'],
  CANCELLED: [],
  CLOSED: [],
}

export function assertProjectTransition(from: ProjectStatus, to: ProjectStatus): void {
  assertTransition(transitions, from, to)
}

export function allowedProjectTransitions(from: ProjectStatus): readonly ProjectStatus[] {
  return transitions[from]
}

export function isProjectStatus(value: string): value is ProjectStatus {
  return (projectStatuses as readonly string[]).includes(value)
}

