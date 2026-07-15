import type { PrismaClient } from '@prisma/client'
import type { AiCallLogSink, AiCallRecord } from '@/modules/ai-providers/domain/ai-call-log'

export class PrismaAiCallLogSink implements AiCallLogSink {
  constructor(private readonly prisma: PrismaClient) {}

  async record(rec: AiCallRecord): Promise<void> {
    await this.prisma.aiCallLog.create({
      data: {
        tenantId: rec.tenantId,
        capability: rec.capability,
        provider: rec.provider,
        model: rec.model,
        promptVersion: rec.promptVersion,
        jobType: rec.jobType,
        entityType: rec.entityType,
        entityId: rec.entityId,
        costEstimate: rec.costEstimate,
        currency: rec.currency,
        success: rec.success ?? true,
        actorId: rec.actorId,
      },
    })
  }
}
