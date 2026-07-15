import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import { prisma } from '@/infrastructure/prisma/client'
import { createObjectStorage } from '@/infrastructure/storage/create-object-storage'
import { failFromError, getServerAuthContext } from '../../_shared/auth'
import { ok } from '../../_shared/json'

export const dynamic = 'force-dynamic'

const DEFAULT_EXPIRES = 300
const MAX_EXPIRES = 3600

function parseExpires(raw: string | null): number {
  if (!raw) return DEFAULT_EXPIRES
  const n = Number.parseInt(raw, 10)
  if (!Number.isFinite(n)) return DEFAULT_EXPIRES
  return Math.min(Math.max(n, 1), MAX_EXPIRES)
}

/**
 * 生成预签名下载 URL。key 必须属于当前租户（getSignedReadUrl 内 assertTenantStorageKey 强制），
 * 跨租户 key 直接 403 语义拒绝。每次签发写审计。
 */
export async function GET(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    const url = new URL(request.url)
    const key = url.searchParams.get('key')?.trim()
    if (!key) throw new Error('key 不能为空')
    const expiresInSeconds = parseExpires(url.searchParams.get('expires'))

    const signedUrl = await createObjectStorage().getSignedReadUrl({
      tenantId: context.tenantId,
      key,
      expiresInSeconds,
    })

    await new PrismaAuditSink(prisma).record(
      auditEventFromContext(context, {
        action: 'storage.download-url-signed',
        entityType: 'StorageObject',
        entityId: key,
        metadata: { expiresInSeconds },
      }),
    )

    return ok({ key, url: signedUrl, expiresInSeconds })
  } catch (error) {
    return failFromError(error, 'STORAGE_DOWNLOAD_URL_FAILED', '下载签名 URL 生成失败', 400)
  }
}
