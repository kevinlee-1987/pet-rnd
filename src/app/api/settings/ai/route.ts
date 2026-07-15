import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { prisma } from '@/infrastructure/prisma/client'
import { AiConfigService } from '@/modules/ai-providers/application/ai-config-service'
import { PrismaAiProviderRepository } from '@/modules/ai-providers/infrastructure/prisma-ai-provider-repository'
import { failFromError, getServerAuthContext } from '../../_shared/auth'
import { ok } from '../../_shared/json'

export const dynamic = 'force-dynamic'

export function aiConfigService(): AiConfigService {
  return new AiConfigService(new PrismaAiProviderRepository(prisma), new PrismaAuditSink(prisma))
}

export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const view = await aiConfigService().getView(context)
    return ok(view)
  } catch (error) {
    return failFromError(error, 'AI_CONFIG_READ_FAILED', 'AI 配置读取失败')
  }
}
