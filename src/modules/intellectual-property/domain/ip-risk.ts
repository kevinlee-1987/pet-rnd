import { assertTransition } from '@/domain/shared/state-machine'
import type { IPRiskLevel } from './production-gate'

/**
 * 知识产权风险领域：严重度(1–5) × 可能性(1–5) = score(1–25)，映射为等级。
 * 等级用于门禁：ORANGE 阻断打样或量产，RED 阻断所有对外资料与量产放行。
 */
export const riskStatuses = [
  'OPEN',
  'MITIGATING',
  'LEGAL_REVIEW',
  'ACCEPTED',
  'CLEARED',
  'BLOCKED',
] as const

export type RiskStatus = (typeof riskStatuses)[number]

/** 已解决状态：门禁不再将其计为未关闭风险。ACCEPTED=授权人员接受，CLEARED=已澄清。 */
const RESOLVED_STATUSES: readonly RiskStatus[] = ['ACCEPTED', 'CLEARED']

export function isResolvedRiskStatus(status: RiskStatus): boolean {
  return RESOLVED_STATUSES.includes(status)
}

const transitions: Readonly<Record<RiskStatus, readonly RiskStatus[]>> = {
  OPEN: ['MITIGATING', 'LEGAL_REVIEW', 'ACCEPTED', 'BLOCKED'],
  MITIGATING: ['LEGAL_REVIEW', 'CLEARED', 'ACCEPTED', 'BLOCKED'],
  LEGAL_REVIEW: ['ACCEPTED', 'CLEARED', 'BLOCKED'],
  ACCEPTED: ['CLEARED', 'LEGAL_REVIEW'],
  BLOCKED: ['MITIGATING', 'LEGAL_REVIEW'],
  CLEARED: [],
}

export function isRiskStatus(value: string): value is RiskStatus {
  return (riskStatuses as readonly string[]).includes(value)
}

export function assertRiskTransition(from: RiskStatus, to: RiskStatus): void {
  assertTransition(transitions, from, to)
}

export function allowedRiskTransitions(from: RiskStatus): readonly RiskStatus[] {
  return transitions[from]
}

/** 朝「已解决」推进的下一步(单跳),供 IP 面板「推进下一步」主按钮。已解决/终态返回 null。 */
const HAPPY_NEXT: Partial<Record<RiskStatus, RiskStatus>> = {
  OPEN: 'MITIGATING',
  MITIGATING: 'CLEARED',
  LEGAL_REVIEW: 'CLEARED',
  ACCEPTED: 'CLEARED',
  BLOCKED: 'MITIGATING',
}
export function riskNextStep(from: RiskStatus): RiskStatus | null {
  return HAPPY_NEXT[from] ?? null
}

/** 严重度与可能性均须为 1–5 的整数。 */
export function assertScoreInputs(severity: number, likelihood: number): void {
  const valid = (n: number) => Number.isInteger(n) && n >= 1 && n <= 5
  if (!valid(severity)) throw new Error('严重度必须是 1–5 的整数')
  if (!valid(likelihood)) throw new Error('可能性必须是 1–5 的整数')
}

export function riskScore(severity: number, likelihood: number): number {
  return severity * likelihood
}

export function riskLevel(score: number): IPRiskLevel {
  if (score >= 15) return 'RED'
  if (score >= 10) return 'ORANGE'
  if (score >= 5) return 'YELLOW'
  return 'GREEN'
}

// ---- 仓储契约 ----

export interface AssessRiskInput {
  category: string
  jurisdictions: string[]
  description: string
  severity: number
  likelihood: number
  sampleId?: string
  ownerId?: string
}

export interface IPRiskView {
  id: string
  category: string
  jurisdictions: string[]
  description: string
  severity: number
  likelihood: number
  score: number
  level: IPRiskLevel
  status: RiskStatus
  createdAt: Date
}

export interface RecordClearanceInput {
  jurisdictions: string[]
  scope: Readonly<Record<string, unknown>>
  conclusion: string
  reviewerId: string
  expiresAt?: Date
}

export interface IPClearanceView {
  id: string
  jurisdictions: string[]
  conclusion: string
  reviewerId: string
  reviewedAt: Date
  expiresAt: Date | null
}

export interface IPRepository {
  projectExists(tenantId: string, projectId: string): Promise<boolean>
  createRisk(
    tenantId: string,
    projectId: string,
    input: AssessRiskInput,
    score: number,
    level: IPRiskLevel,
  ): Promise<{ riskId: string; level: IPRiskLevel }>
  getRiskStatus(tenantId: string, riskId: string): Promise<RiskStatus | null>
  updateRiskStatus(tenantId: string, riskId: string, toStatus: RiskStatus): Promise<void>
  listRisks(tenantId: string, projectId: string): Promise<IPRiskView[]>
  /** 未解决（非 ACCEPTED/CLEARED）风险的等级列表，供量产门禁使用。 */
  openRiskLevels(tenantId: string, projectId: string): Promise<IPRiskLevel[]>
  createClearance(
    tenantId: string,
    projectId: string,
    input: RecordClearanceInput,
  ): Promise<{ clearanceId: string }>
  listClearances(tenantId: string, projectId: string): Promise<IPClearanceView[]>
  latestClearanceId(tenantId: string, projectId: string): Promise<string | null>
}
