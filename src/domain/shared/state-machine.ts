export class InvalidStateTransitionError extends Error {
  constructor(from: string, to: string) {
    super(`非法状态流转：${from} -> ${to}`)
    this.name = 'InvalidStateTransitionError'
  }
}

export function assertTransition<T extends string>(
  transitions: Readonly<Record<T, readonly T[]>>,
  from: T,
  to: T,
): void {
  if (!transitions[from].includes(to)) throw new InvalidStateTransitionError(from, to)
}
