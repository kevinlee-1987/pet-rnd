import { describe, expect, it } from 'vitest'
import { decryptSecret, encryptSecret, last4 } from '@/infrastructure/crypto/secret-cipher'

describe('secret-cipher', () => {
  it('round-trips a secret through encrypt/decrypt', () => {
    const secret = 'sk-abc123-VERY-secret-key'
    const cipher = encryptSecret(secret)
    expect(cipher).not.toContain(secret)
    expect(cipher.split('.')).toHaveLength(4)
    expect(decryptSecret(cipher)).toBe(secret)
  })

  it('produces different ciphertext each time (random salt/iv)', () => {
    const a = encryptSecret('same-input')
    const b = encryptSecret('same-input')
    expect(a).not.toBe(b)
    expect(decryptSecret(a)).toBe('same-input')
    expect(decryptSecret(b)).toBe('same-input')
  })

  it('rejects tampered ciphertext (GCM auth)', () => {
    const cipher = encryptSecret('secret')
    const parts = cipher.split('.')
    const tampered = [parts[0], parts[1], parts[2], Buffer.from('evil').toString('base64')].join('.')
    expect(() => decryptSecret(tampered)).toThrow()
  })

  it('last4 masks to trailing 4 chars', () => {
    expect(last4('sk-1234567890')).toBe('7890')
    expect(last4('ab')).toBe('ab')
  })
})
