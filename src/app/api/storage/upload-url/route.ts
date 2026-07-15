import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import { prisma } from '@/infrastructure/prisma/client'
import { createObjectStorage } from '@/infrastructure/storage/create-object-storage'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import { failFromError, getServerAuthContext } from '../../_shared/auth'
import { ok } from '../../_shared/json'

export const dynamic = 'force-dynamic'

const DEFAULT_EXPIRES = 300
const MAX_EXPIRES = 3600

interface UploadBody {
  keySuffix?: unknown
  contentType?: unknown
  expiresInSeconds?: unknown
}

function parseBody(value: unknown): { keySuffix: string; contentType: string; expiresInSeconds: number } {
  if (!value || typeof value !== 'object') throw new Error('请求体不能为空')
  const body = value as UploadBody
  if (typeof body.keySuffix !== 'string' || !body.keySuffix.trim()) {
    throw new Error('keySuffix 不能为空')
  }
  if (typeof body.contentType !== 'string' || !body.contentType.trim()) {
    throw new Error('contentType 不能为空')
  }
  let expires = DEFAULT_EXPIRES
  if (typeof body.expiresInSeconds === 'number' && Number.isFinite(body.expiresInSeconds)) {
    expires = Math.min(Math.max(Math.trunc(body.expiresInSeconds), 1), MAX_EXPIRES)
  }
  return { keySuffix: body.keySuffix.trim(), contentType: body.contentType.trim(), expiresInSeconds: expires }
}

/**
 * 生成预签名上传 URL：客户端凭此直传对象字节，key 一律落在本租户前缀内，
 * 越租户/越界路径在 tenantStorageKey 层被拒。每次签发写审计。
 */
export async function POST(request: Request) {
  try {
    const context = await getServerAuthContext(request)
    assertAuthorized(context, 'source.manage')
    const { keySuffix, contentType, expiresInSeconds } = parseBody(await request.json().catch(() => undefined))

    const signed = await createObjectStorage().getSignedWriteUrl({
      tenantId: context.tenantId,
      keySuffix,
      contentType,
      expiresInSeconds,
    })

    await new PrismaAuditSink(prisma).record(
      auditEventFromContext(context, {
        action: 'storage.upload-url-signed',
        entityType: 'StorageObject',
        entityId: signed.key,
        metadata: { contentType, expiresInSeconds },
      }),
    )

    return ok(signed, { status: 201 })
  } catch (error) {
    return failFromError(error, 'STORAGE_UPLOAD_URL_FAILED', '上传签名 URL 生成失败', 400)
  }
}
