import { describe, expect, it } from 'vitest'
import type { AuditEvent, AuditSink } from '@/infrastructure/audit/audit-event'
import type { AiCallRecord } from '@/modules/ai-providers/domain/ai-call-log'
import { AnalyzeReferenceHandler } from '@/workers/knowledge-ai/analyze-reference-handler'
import { MockDesignAiProvider } from '@/modules/knowledge-ai/infrastructure/mock-design-ai-provider'

class MemoryAudit implements AuditSink {
  readonly events: AuditEvent[] = []
  async record(e: AuditEvent) { this.events.push(e) }
}

describe('analyze-reference handler', () => {
  it('分析参考素材、落审计与 AI 调用记录', async () => {
    const audit = new MemoryAudit()
    const calls: AiCallRecord[] = []
    const handler = new AnalyzeReferenceHandler({
      resolveProvider: async () => new MockDesignAiProvider(),
      auditSink: audit,
      aiCallLog: { async record(r) { calls.push(r) } },
    })

    const result = await handler.handle({
      name: 'ai.analyze-reference',
      data: {
        tenantId: 'tenant_1',
        idempotencyKey: 'k',
        payload: { referenceAssetIds: ['a1', 'a2'], conceptVersionId: 'cv_1', promptVersion: 'reference/v1', actorId: 'u1' },
      },
    })

    expect(result.analyzed).toBe(2)
    expect(result.summary).toBeTruthy()
    expect(audit.events[0]?.action).toBe('reference.analyzed')
    expect(audit.events[0]?.metadata).toMatchObject({ referenceCount: 2 })
    expect(calls[0]).toMatchObject({ capability: 'image', jobType: 'ai.analyze-reference' })
  })

  it('空 referenceAssetIds 拒绝', async () => {
    const handler = new AnalyzeReferenceHandler({ resolveProvider: async () => new MockDesignAiProvider() })
    await expect(
      handler.handle({ name: 'ai.analyze-reference', data: { tenantId: 't', idempotencyKey: 'k', payload: { referenceAssetIds: [] } } }),
    ).rejects.toThrow('referenceAssetIds')
  })
})
