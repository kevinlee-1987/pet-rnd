import { describe, expect, it } from 'vitest'
import type { AuditEvent, AuditSink } from '@/infrastructure/audit/audit-event'
import { ForbiddenError } from '@/modules/identity/domain/auth-errors'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { SaveInspirationFromSnapshotUseCase } from '@/modules/intelligence/application/save-inspiration-from-snapshot'
import type {
  InspirationRepository,
  InspirationSummary,
  SaveInspirationFromSnapshotInput,
  SavedInspiration,
} from '@/modules/intelligence/domain/inspiration'

const owner: AuthContext = { tenantId: 'tenant_1', userId: 'user_1', role: 'OWNER' }
const viewer: AuthContext = { tenantId: 'tenant_1', userId: 'user_v', role: 'VIEWER' }

class MemoryAuditSink implements AuditSink {
  readonly events: AuditEvent[] = []
  async record(event: AuditEvent): Promise<void> {
    this.events.push(event)
  }
}

class CapturingInspirationRepository implements InspirationRepository {
  calls: Array<{ tenantId: string; input: SaveInspirationFromSnapshotInput }> = []

  async saveFromSnapshot(
    tenantId: string,
    input: SaveInspirationFromSnapshotInput,
  ): Promise<SavedInspiration> {
    this.calls.push({ tenantId, input })
    return { inspirationId: 'insp_1', sourceProductId: 'sp_1', assetId: 'asset_1' }
  }

  async listByTenant(): Promise<InspirationSummary[]> {
    return []
  }
}

describe('save inspiration from snapshot', () => {
  it('requires inspiration.write capability', async () => {
    const repo = new CapturingInspirationRepository()
    const useCase = new SaveInspirationFromSnapshotUseCase(repo, new MemoryAuditSink())

    await expect(useCase.execute(viewer, { snapshotId: 'snap_1' })).rejects.toBeInstanceOf(ForbiddenError)
    expect(repo.calls).toHaveLength(0)
  })

  it('passes tenant scope and forces REFERENCE_ONLY rights, never a client value', async () => {
    const repo = new CapturingInspirationRepository()
    const audit = new MemoryAuditSink()
    const useCase = new SaveInspirationFromSnapshotUseCase(repo, audit)

    const result = await useCase.execute(owner, { snapshotId: 'snap_1', note: '  好造型  ' })

    expect(result).toEqual({ inspirationId: 'insp_1', sourceProductId: 'sp_1', assetId: 'asset_1' })
    expect(repo.calls).toHaveLength(1)
    expect(repo.calls[0]?.tenantId).toBe(owner.tenantId)
    expect(repo.calls[0]?.input.rightsStatus).toBe('REFERENCE_ONLY')
    // note 被 trim
    expect(repo.calls[0]?.input.note).toBe('好造型')
  })

  it('records an audit event with the reference rights status', async () => {
    const repo = new CapturingInspirationRepository()
    const audit = new MemoryAuditSink()
    const useCase = new SaveInspirationFromSnapshotUseCase(repo, audit)

    await useCase.execute(owner, { snapshotId: 'snap_1' })

    expect(audit.events).toHaveLength(1)
    expect(audit.events[0]?.action).toBe('inspiration.save-from-snapshot')
    expect(audit.events[0]?.tenantId).toBe(owner.tenantId)
    expect(audit.events[0]?.entityId).toBe('insp_1')
    expect(audit.events[0]?.metadata?.rightsStatus).toBe('REFERENCE_ONLY')
  })

  it('rejects an empty snapshot id before touching the repository', async () => {
    const repo = new CapturingInspirationRepository()
    const useCase = new SaveInspirationFromSnapshotUseCase(repo, new MemoryAuditSink())

    await expect(useCase.execute(owner, { snapshotId: '   ' })).rejects.toThrow('快照 ID 不能为空')
    expect(repo.calls).toHaveLength(0)
  })
})
