export interface R2Config {
  accountId: string
  accessKeyId: string
  secretAccessKey: string
  bucket: string
  publicBaseUrl?: string
  /** 自定义 S3 兼容端点（如本地 MinIO）。设置后覆盖 Cloudflare R2 端点。 */
  endpoint?: string
  /** 是否使用 path-style 寻址（MinIO 等本地服务需要）。默认端点用 virtual-host。 */
  forcePathStyle?: boolean
}

export function r2Endpoint(accountId: string): string {
  if (!accountId.trim()) throw new Error('R2_ACCOUNT_ID 未配置')
  return `https://${accountId}.r2.cloudflarestorage.com`
}

/** 解析实际使用的 S3 端点：优先自定义端点（MinIO），否则按 accountId 拼 R2 端点。 */
export function resolveEndpoint(config: R2Config): string {
  return config.endpoint?.trim() ? config.endpoint.trim() : r2Endpoint(config.accountId)
}

export function readR2Config(env: Partial<Record<string, string | undefined>> = process.env): R2Config {
  const accountId = env.R2_ACCOUNT_ID
  const accessKeyId = env.R2_ACCESS_KEY_ID
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY
  const bucket = env.R2_BUCKET
  const endpoint = env.R2_ENDPOINT

  // 有自定义端点（MinIO/S3 兼容网关）时不强制 accountId；否则走 Cloudflare 需要 accountId。
  if (!endpoint && !accountId) throw new Error('R2_ACCOUNT_ID 未配置')
  if (!accessKeyId) throw new Error('R2_ACCESS_KEY_ID 未配置')
  if (!secretAccessKey) throw new Error('R2_SECRET_ACCESS_KEY 未配置')
  if (!bucket) throw new Error('R2_BUCKET 未配置')

  return {
    accountId: accountId ?? '',
    accessKeyId,
    secretAccessKey,
    bucket,
    publicBaseUrl: env.R2_PUBLIC_BASE_URL,
    endpoint: endpoint?.trim() || undefined,
    // 自定义端点默认用 path-style（MinIO 兼容性最好），可用 R2_FORCE_PATH_STYLE=false 关闭。
    forcePathStyle: endpoint?.trim() ? env.R2_FORCE_PATH_STYLE !== 'false' : false,
  }
}
