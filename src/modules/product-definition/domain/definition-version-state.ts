import { assertTransition } from '@/domain/shared/state-machine'

/**
 * 产品定义版本状态机（复用 Prisma VersionStatus）。
 * DRAFT → FROZEN → SUPERSEDED。冻结后不可修改，只能创建新版本；历史版本不可覆盖。
 */
export const definitionVersionStatuses = ['DRAFT', 'FROZEN', 'SUPERSEDED'] as const

export type DefinitionVersionStatus = (typeof definitionVersionStatuses)[number]

const transitions: Readonly<Record<DefinitionVersionStatus, readonly DefinitionVersionStatus[]>> = {
  DRAFT: ['FROZEN'],
  FROZEN: ['SUPERSEDED'],
  SUPERSEDED: [],
}

export function isDefinitionVersionStatus(value: string): value is DefinitionVersionStatus {
  return (definitionVersionStatuses as readonly string[]).includes(value)
}

export function assertDefinitionVersionTransition(
  from: DefinitionVersionStatus,
  to: DefinitionVersionStatus,
): void {
  assertTransition(transitions, from, to)
}
