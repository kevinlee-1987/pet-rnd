import { assertTransition } from '@/domain/shared/state-machine'

/**
 * BOM 版本状态机（复用 Prisma VersionStatus）。
 * DRAFT → FROZEN → SUPERSEDED。冻结后不可修改，只能创建新版本；
 * 每个打样版本明确引用一个冻结 BOM 版本。
 */
export const bomVersionStatuses = ['DRAFT', 'FROZEN', 'SUPERSEDED'] as const

export type BomVersionStatus = (typeof bomVersionStatuses)[number]

const transitions: Readonly<Record<BomVersionStatus, readonly BomVersionStatus[]>> = {
  DRAFT: ['FROZEN'],
  FROZEN: ['SUPERSEDED'],
  SUPERSEDED: [],
}

export function isBomVersionStatus(value: string): value is BomVersionStatus {
  return (bomVersionStatuses as readonly string[]).includes(value)
}

export function assertBomVersionTransition(from: BomVersionStatus, to: BomVersionStatus): void {
  assertTransition(transitions, from, to)
}
