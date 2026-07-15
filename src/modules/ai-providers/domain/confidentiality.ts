/**
 * 机密等级与模型准入。核心策略:严格机密内容不得发往外部 API(数据离开边界),
 * 只能走自托管/本地模型;越机密,可用的 provider 越受限。
 */
import type { AiProviderId } from './ai-provider'

export type ConfidentialityLevel = 'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL' | 'STRICT'

export const CONFIDENTIALITY_ORDER: Record<ConfidentialityLevel, number> = {
  PUBLIC: 0,
  INTERNAL: 1,
  CONFIDENTIAL: 2,
  STRICT: 3,
}

/** 抓取的外部产品数据默认按「内部」处理(可用外部模型解析);企业自有严格资料另行标 STRICT。 */
export const DEFAULT_CONFIDENTIALITY: ConfidentialityLevel = 'INTERNAL'

/** 数据是否离开本地边界(外部厂商 API)。local = 自托管(Ollama/LM Studio),数据不外发。 */
export function providerIsExternal(provider: AiProviderId): boolean {
  return provider !== 'local'
}

/**
 * 每个 provider 能处理的最高机密等级:
 *   - local(自托管):STRICT(数据不出边界)
 *   - 外部 API:CONFIDENTIAL(允许内部/机密,但 STRICT 严格机密禁止外发)
 */
export function maxConfidentialityFor(provider: AiProviderId): ConfidentialityLevel {
  return providerIsExternal(provider) ? 'CONFIDENTIAL' : 'STRICT'
}

/** 校验 provider 是否获准处理该机密等级的内容;不满足抛错(阻断未批准模型处理严格机密)。 */
export function assertModelApprovedForConfidentiality(
  level: ConfidentialityLevel,
  provider: AiProviderId,
): void {
  const allowed = maxConfidentialityFor(provider)
  if (CONFIDENTIALITY_ORDER[level] > CONFIDENTIALITY_ORDER[allowed]) {
    throw new Error(
      `机密等级 ${level} 的内容不得发往外部模型「${provider}」(仅自托管模型可处理严格机密);请改用本地模型或降级内容机密等级。`,
    )
  }
}
