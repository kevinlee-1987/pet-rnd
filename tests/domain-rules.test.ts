import { describe, expect, it } from 'vitest'
import { stableHash } from '@/domain/shared/stable-hash'
import { InvalidStateTransitionError } from '@/domain/shared/state-machine'
import { jobDeduplicationId, type TenantJob } from '@/infrastructure/queue/job-contract'
import { assertTenantStorageKey, tenantStorageKey } from '@/infrastructure/storage/tenant-key'
import { evaluateProductionGate } from '@/modules/intellectual-property/domain/production-gate'
import { assertProjectTransition } from '@/modules/product-definition/domain/project-state'

describe('domain invariants', () => {
  it('normalizes stable hashes independent of object key order', () => {
    expect(stableHash({ b: 2, a: { d: 4, c: 3 }, empty: undefined })).toBe(
      stableHash({ a: { c: 3, d: 4 }, b: 2 }),
    )
  })

  it('keeps object storage keys scoped to the tenant prefix', () => {
    const key = tenantStorageKey('tenant_1', '/assets/photo.png')

    expect(key).toBe('tenants/tenant_1/assets/photo.png')
    expect(() => assertTenantStorageKey('tenant_2', key)).toThrow('存储路径不属于当前租户')
    expect(() => tenantStorageKey('tenant_1', '../secret.png')).toThrow('非法存储路径')
  })

  it('uses BullMQ-safe deterministic deduplication ids', () => {
    const job: TenantJob = {
      tenantId: 'tenant:alpha',
      idempotencyKey: 'source-discover:brand-1:initial',
      payload: { brandId: 'brand-1' },
    }

    expect(jobDeduplicationId('source.discover', job)).toBe(
      'tenant_alpha__source.discover__source-discover_brand-1_initial',
    )
  })

  it('blocks invalid project state transitions', () => {
    expect(() => assertProjectTransition('PLANNING', 'DESIGNING')).not.toThrow()
    expect(() => assertProjectTransition('PLANNING', 'PRODUCTION_READY')).toThrow(InvalidStateTransitionError)
  })

  it('blocks production readiness when ORANGE or RED IP risks remain open', () => {
    const result = evaluateProductionGate({
      approvedConceptVersionId: 'concept-version-1',
      frozenDefinitionVersionId: 'definition-version-1',
      frozenBomVersionId: 'bom-version-1',
      approvedFinalSampleId: 'sample-1',
      requiredTestsPassed: true,
      ownershipComplete: true,
      ipClearanceId: 'ip-clearance-1',
      openRiskLevels: ['ORANGE'],
    })

    expect(result.allowed).toBe(false)
    expect(result.reasons).toContain('存在未关闭的高风险知识产权事项')
  })
})
