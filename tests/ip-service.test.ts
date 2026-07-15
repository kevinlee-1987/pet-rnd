import { describe, expect, it } from 'vitest'
import type { AuditEvent, AuditSink } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { ForbiddenError } from '@/modules/identity/domain/auth-errors'
import { InvalidStateTransitionError } from '@/domain/shared/state-machine'
import { IPService } from '@/modules/intellectual-property/application/ip-service'
import { riskLevel, riskScore, type AssessRiskInput, type IPClearanceView, type IPRepository, type IPRiskView, type RecordClearanceInput, type RiskStatus } from '@/modules/intellectual-property/domain/ip-risk'
import type { IPRiskLevel } from '@/modules/intellectual-property/domain/production-gate'

const reviewer: AuthContext = { tenantId: 'tenant_1', userId: 'user_ip', role: 'IP_REVIEWER' }
const designer: AuthContext = { tenantId: 'tenant_1', userId: 'user_d', role: 'DESIGNER' }

class MemoryAuditSink implements AuditSink {
  readonly events: AuditEvent[] = []
  async record(event: AuditEvent): Promise<void> {
    this.events.push(event)
  }
}

class FakeIPRepository implements IPRepository {
  projectOk = true
  risks: Array<{ input: AssessRiskInput; score: number; level: IPRiskLevel }> = []
  statusUpdates: Array<{ riskId: string; toStatus: RiskStatus }> = []
  clearances: RecordClearanceInput[] = []
  status: RiskStatus | null = 'OPEN'

  async projectExists() {
    return this.projectOk
  }
  async createRisk(_t: string, _p: string, input: AssessRiskInput, score: number, level: IPRiskLevel) {
    this.risks.push({ input, score, level })
    return { riskId: 'risk_1', level }
  }
  async getRiskStatus() {
    return this.status
  }
  async updateRiskStatus(_t: string, riskId: string, toStatus: RiskStatus) {
    this.statusUpdates.push({ riskId, toStatus })
  }
  async listRisks(): Promise<IPRiskView[]> {
    return []
  }
  async openRiskLevels(): Promise<IPRiskLevel[]> {
    return []
  }
  async createClearance(_t: string, _p: string, input: RecordClearanceInput) {
    this.clearances.push(input)
    return { clearanceId: 'clr_1' }
  }
  async listClearances(): Promise<IPClearanceView[]> {
    return []
  }
  async latestClearanceId(): Promise<string | null> {
    return null
  }
}

describe('ip risk scoring', () => {
  it('maps severity × likelihood to a level band', () => {
    expect(riskLevel(riskScore(1, 1))).toBe('GREEN') // 1
    expect(riskLevel(riskScore(2, 3))).toBe('YELLOW') // 6
    expect(riskLevel(riskScore(4, 3))).toBe('ORANGE') // 12
    expect(riskLevel(riskScore(5, 5))).toBe('RED') // 25
    expect(riskLevel(riskScore(5, 3))).toBe('RED') // 15
  })
})

describe('ip service — assess risk', () => {
  it('requires ip.review capability', async () => {
    const repo = new FakeIPRepository()
    const service = new IPService(repo, new MemoryAuditSink())
    await expect(
      service.assessRisk(designer, 'p1', { category: '外观', description: 'x', severity: 3, likelihood: 3, jurisdictions: [] }),
    ).rejects.toBeInstanceOf(ForbiddenError)
    expect(repo.risks).toHaveLength(0)
  })

  it('computes score+level, and audits (IP_REVIEWER)', async () => {
    const repo = new FakeIPRepository()
    const audit = new MemoryAuditSink()
    const service = new IPService(repo, audit)
    const result = await service.assessRisk(reviewer, 'p1', {
      category: '外观设计',
      description: '与在先外观高度相似',
      severity: 4,
      likelihood: 4,
      jurisdictions: ['CN', 'US'],
    })
    expect(result.level).toBe('RED') // 16
    expect(repo.risks[0]?.score).toBe(16)
    expect(audit.events[0]?.metadata).toMatchObject({ level: 'RED', score: 16 })
  })

  it('rejects severity or likelihood outside 1–5', async () => {
    const repo = new FakeIPRepository()
    const service = new IPService(repo, new MemoryAuditSink())
    await expect(
      service.assessRisk(reviewer, 'p1', { category: 'c', description: 'd', severity: 6, likelihood: 3, jurisdictions: [] }),
    ).rejects.toThrow('严重度必须是 1–5 的整数')
  })
})

describe('ip service — risk status machine', () => {
  it('allows OPEN → LEGAL_REVIEW and audits', async () => {
    const repo = new FakeIPRepository()
    repo.status = 'OPEN'
    const audit = new MemoryAuditSink()
    const service = new IPService(repo, audit)
    await service.changeRiskStatus(reviewer, 'risk_1', 'LEGAL_REVIEW')
    expect(repo.statusUpdates[0]).toEqual({ riskId: 'risk_1', toStatus: 'LEGAL_REVIEW' })
  })

  it('rejects an illegal transition (OPEN → CLEARED)', async () => {
    const repo = new FakeIPRepository()
    repo.status = 'OPEN'
    const service = new IPService(repo, new MemoryAuditSink())
    await expect(service.changeRiskStatus(reviewer, 'risk_1', 'CLEARED')).rejects.toBeInstanceOf(
      InvalidStateTransitionError,
    )
  })
})

describe('ip service — clearance', () => {
  it('records a clearance with the reviewer from context', async () => {
    const repo = new FakeIPRepository()
    const audit = new MemoryAuditSink()
    const service = new IPService(repo, audit)
    await service.recordClearance(reviewer, 'p1', { conclusion: 'CN 已放行', jurisdictions: ['CN'] })
    expect(repo.clearances[0]?.reviewerId).toBe(reviewer.userId)
    expect(audit.events[0]?.action).toBe('ip.clearance.record')
  })

  it('requires ip.review to record a clearance', async () => {
    const repo = new FakeIPRepository()
    const service = new IPService(repo, new MemoryAuditSink())
    await expect(
      service.recordClearance(designer, 'p1', { conclusion: 'x', jurisdictions: [] }),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })
})
