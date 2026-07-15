import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto'

/**
 * 对称加密敏感配置(如模型 API key),AES-256-GCM。
 * 密钥由 VISION_CONFIG_SECRET(优先)或 AUTH_SESSION_SECRET 经 scrypt 派生。
 * 密文格式:base64(salt).base64(iv).base64(authTag).base64(ciphertext)。
 * 目标是"入库不明文",不是抵御拿到进程内存/env 的攻击者。
 */

const ALGO = 'aes-256-gcm'

function masterSecret(): string {
  const secret = process.env.VISION_CONFIG_SECRET?.trim() || process.env.AUTH_SESSION_SECRET?.trim()
  if (secret) return secret
  if (process.env.NODE_ENV === 'production') {
    throw new Error('生产环境必须设置 VISION_CONFIG_SECRET 或 AUTH_SESSION_SECRET 以加密模型密钥')
  }
  return 'pet-rnd-dev-insecure-secret'
}

export function encryptSecret(plaintext: string): string {
  const salt = randomBytes(16)
  const key = scryptSync(masterSecret(), salt, 32)
  const iv = randomBytes(12)
  const cipher = createCipheriv(ALGO, key, iv)
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  return [salt, iv, authTag, ciphertext].map((b) => b.toString('base64')).join('.')
}

export function decryptSecret(payload: string): string {
  const parts = payload.split('.')
  if (parts.length !== 4) throw new Error('密文格式非法')
  const [salt, iv, authTag, ciphertext] = parts.map((p) => Buffer.from(p, 'base64'))
  const key = scryptSync(masterSecret(), salt, 32)
  const decipher = createDecipheriv(ALGO, key, iv)
  decipher.setAuthTag(authTag)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
}

/** 掩码显示:只留后 4 位,其余固定星号。用于列表回显,不暴露长度。 */
export function last4(secret: string): string {
  return secret.length <= 4 ? secret : secret.slice(-4)
}
