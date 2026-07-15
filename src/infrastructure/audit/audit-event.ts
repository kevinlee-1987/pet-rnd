import type { AuthContext } from '@/modules/identity/domain/auth-context'

export interface AuditEvent {
  tenantId: string
  actorId?: string
  action: string
  entityType: string
  entityId: string
  metadata?: Readonly<Record<string, unknown>>
  occurredAt: Date
}

export interface AuditSink {
  record(event: AuditEvent): Promise<void>
}

export function auditEventFromContext(
  context: AuthContext,
  input: Omit<AuditEvent, 'tenantId' | 'actorId' | 'occurredAt'>,
): AuditEvent {
  return {
    ...input,
    tenantId: context.tenantId,
    actorId: context.userId,
    occurredAt: new Date(),
  }
}
