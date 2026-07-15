import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { assertTenantStorageKey, tenantStorageKey } from './tenant-key'
import type {
  ObjectStorage,
  PutObjectInput,
  SignedObjectUrlInput,
  SignedUpload,
  SignedUploadUrlInput,
  StoredObject,
} from './object-storage'
import { resolveEndpoint, type R2Config } from './r2-config'

const MAX_EXPIRES_SECONDS = 3600

function assertExpiry(seconds: number): void {
  if (seconds <= 0 || seconds > MAX_EXPIRES_SECONDS) {
    throw new Error('签名 URL 有效期必须在 1 到 3600 秒之间')
  }
}

export class R2ObjectStorage implements ObjectStorage {
  private readonly client: S3Client

  constructor(private readonly config: R2Config) {
    this.client = new S3Client({
      region: 'auto',
      endpoint: resolveEndpoint(config),
      forcePathStyle: config.forcePathStyle ?? false,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    })
  }

  async putObject(input: PutObjectInput): Promise<StoredObject> {
    const key = tenantStorageKey(input.tenantId, input.keySuffix)
    const result = await this.client.send(
      new PutObjectCommand({
        Bucket: this.config.bucket,
        Key: key,
        Body: input.body,
        ContentType: input.contentType,
        Metadata: input.metadata,
      }),
    )

    return { key, etag: result.ETag }
  }

  async getSignedReadUrl(input: SignedObjectUrlInput): Promise<string> {
    assertTenantStorageKey(input.tenantId, input.key)
    assertExpiry(input.expiresInSeconds)

    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.config.bucket,
        Key: input.key,
      }),
      { expiresIn: input.expiresInSeconds },
    )
  }

  async getSignedWriteUrl(input: SignedUploadUrlInput): Promise<SignedUpload> {
    // 从 keySuffix 推导本租户 key（内含 .. / 越界校验），保证客户端无法越租户上传。
    const key = tenantStorageKey(input.tenantId, input.keySuffix)
    assertExpiry(input.expiresInSeconds)

    const url = await getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.config.bucket,
        Key: key,
        ContentType: input.contentType,
      }),
      { expiresIn: input.expiresInSeconds },
    )
    return { key, url }
  }

  async deleteObject(tenantId: string, key: string): Promise<void> {
    assertTenantStorageKey(tenantId, key)
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.config.bucket,
        Key: key,
      }),
    )
  }
}
