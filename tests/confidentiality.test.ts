import { describe, expect, it } from 'vitest'
import {
  assertModelApprovedForConfidentiality,
  maxConfidentialityFor,
  providerIsExternal,
} from '@/modules/ai-providers/domain/confidentiality'

describe('机密等级模型准入', () => {
  it('local 自托管不外发,外部厂商外发', () => {
    expect(providerIsExternal('local')).toBe(false)
    expect(providerIsExternal('openai')).toBe(true)
    expect(providerIsExternal('tripo')).toBe(true)
  })

  it('local 可处理到 STRICT,外部最高 CONFIDENTIAL', () => {
    expect(maxConfidentialityFor('local')).toBe('STRICT')
    expect(maxConfidentialityFor('openai')).toBe('CONFIDENTIAL')
  })

  it('严格机密内容禁止发往外部模型', () => {
    expect(() => assertModelApprovedForConfidentiality('STRICT', 'openai')).toThrow('不得发往外部模型')
    expect(() => assertModelApprovedForConfidentiality('STRICT', 'qwen')).toThrow('严格机密')
  })

  it('严格机密可走本地模型', () => {
    expect(() => assertModelApprovedForConfidentiality('STRICT', 'local')).not.toThrow()
  })

  it('内部/机密/公开内容可走外部模型', () => {
    expect(() => assertModelApprovedForConfidentiality('INTERNAL', 'openai')).not.toThrow()
    expect(() => assertModelApprovedForConfidentiality('CONFIDENTIAL', 'gemini')).not.toThrow()
    expect(() => assertModelApprovedForConfidentiality('PUBLIC', 'doubao')).not.toThrow()
  })
})
