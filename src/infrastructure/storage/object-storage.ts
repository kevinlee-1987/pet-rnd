export interface PutObjectInput {
  tenantId: string
  keySuffix: string
  body: Uint8Array | string
  contentType: string
  metadata?: Readonly<Record<string, string>>
}

export interface StoredObject {
  key: string
  etag?: string
}

export interface SignedObjectUrlInput {
  tenantId: string
  key: string
  expiresInSeconds: number
}

export interface SignedUploadUrlInput {
  tenantId: string
  keySuffix: string
  contentType: string
  expiresInSeconds: number
}

export interface SignedUpload {
  /** 上传后对象的完整租户 key（tenants/<tenantId>/...）。 */
  key: string
  /** 预签名 PUT URL，客户端用它直传对象字节。 */
  url: string
}

export interface ObjectStorage {
  putObject(input: PutObjectInput): Promise<StoredObject>
  getSignedReadUrl(input: SignedObjectUrlInput): Promise<string>
  /** 预签名上传 URL：客户端凭此直传，key 一律落在本租户前缀内。 */
  getSignedWriteUrl(input: SignedUploadUrlInput): Promise<SignedUpload>
  deleteObject(tenantId: string, key: string): Promise<void>
}
