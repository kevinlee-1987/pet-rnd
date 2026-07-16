import { PrismaAuditSink } from '@/infrastructure/audit/prisma-audit-sink'
import { auditEventFromContext } from '@/infrastructure/audit/audit-event'
import { prisma } from '@/infrastructure/prisma/client'
import { assertTenantStorageKey } from '@/infrastructure/storage/tenant-key'
import { assertAuthorized } from '@/modules/identity/domain/auth-context'
import { failFromError, getServerAuthContext } from '../../../_shared/auth'
import { ok } from '../../../_shared/json'

export const dynamic = 'force-dynamic'

const PROJECT_ATTACHMENT = 'PROJECT_ATTACHMENT'

interface RegisterBody {
  key?: unknown
  filename?: unknown
  contentType?: unknown
  purpose?: unknown
}

async function assertProjectInTenant(projectId: string, tenantId: string): Promise<void> {
  const p = await prisma.developmentProject.findFirst({ where: { id: projectId, tenantId }, select: { id: true } })
  if (!p) throw new Error('项目不存在或不属于当前租户')
}

/** 列出项目附件。 */
export async function GET(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  try {
    const context = await getServerAuthContext(request)
    const { projectId } = await params
    await assertProjectInTenant(projectId, context.tenantId)

    const rows = await prisma.projectAsset.findMany({
      where: { projectId, asset: { tenantId: context.tenantId } },
      orderBy: { createdAt: 'desc' },
      select: {
        purpose: true,
        filename: true,
        createdAt: true,
        asset: { select: { id: true, storageKey: true, assetType: true, rightsStatus: true } },
      },
    })

    return ok({
      attachments: rows.map((r) => ({
        assetId: r.asset.id,
        storageKey: r.asset.storageKey,
        filename: r.filename,
        purpose: r.purpose,
        rightsStatus: r.asset.rightsStatus,
        createdAt: r.createdAt.toISOString(),
      })),
    })
  } catch (error) {
    return failFromError(error, 'PROJECT_ASSETS_READ_FAILED', '项目附件读取失败')
  }
}

/** 登记一个已经过签名 URL 直传对象存储的附件(创建 Asset + ProjectAsset)。 */
export async function POST(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  try {
    const context = await getServerAuthContext(request)
    assertAuthorized(context, 'project.write')
    const { projectId } = await params
    await assertProjectInTenant(projectId, context.tenantId)

    const body = (await request.json().catch(() => ({}))) as RegisterBody
    if (typeof body.key !== 'string' || !body.key.trim()) throw new Error('key 不能为空')
    const key = body.key.trim()
    // 再次校验对象 key 属于本租户(签名上传本已限定,双保险)。
    assertTenantStorageKey(context.tenantId, key)
    const filename = typeof body.filename === 'string' && body.filename.trim() ? body.filename.trim().slice(0, 200) : null
    const contentType = typeof body.contentType === 'string' ? body.contentType.slice(0, 120) : null
    const purpose = typeof body.purpose === 'string' && body.purpose.trim() ? body.purpose.trim() : 'ENGINEERING_FILE'

    const created = await prisma.$transaction(async (tx) => {
      const asset = await tx.asset.create({
        data: {
          tenantId: context.tenantId,
          assetType: PROJECT_ATTACHMENT,
          rightsStatus: 'USER_OWNED',
          storageKey: key,
          metadata: { filename, contentType, uploadedBy: context.userId },
        },
        select: { id: true },
      })
      await tx.projectAsset.create({ data: { projectId, assetId: asset.id, purpose, filename } })
      return asset
    })

    await new PrismaAuditSink(prisma).record(
      auditEventFromContext(context, {
        action: 'project.attachment.added',
        entityType: 'ProjectAsset',
        entityId: created.id,
        metadata: { projectId, filename, purpose },
      }),
    )

    return ok({ assetId: created.id, filename, purpose }, { status: 201 })
  } catch (error) {
    return failFromError(error, 'PROJECT_ASSET_ADD_FAILED', '项目附件登记失败', 400)
  }
}
