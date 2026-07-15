import { describe, expect, it } from 'vitest'
import type { AuditEvent, AuditSink } from '@/infrastructure/audit/audit-event'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { ForbiddenError } from '@/modules/identity/domain/auth-errors'
import { InspirationBoardService } from '@/modules/intelligence/application/inspiration-board-service'
import type {
  CreateInspirationBoardInput,
  InspirationBoardDetail,
  InspirationBoardRepository,
  InspirationBoardSummary,
} from '@/modules/intelligence/domain/inspiration-board'

const owner: AuthContext = { tenantId: 'tenant_1', userId: 'user_1', role: 'OWNER' }
const viewer: AuthContext = { tenantId: 'tenant_1', userId: 'user_v', role: 'VIEWER' }

class MemoryAuditSink implements AuditSink {
  readonly events: AuditEvent[] = []
  async record(event: AuditEvent): Promise<void> {
    this.events.push(event)
  }
}

class CapturingBoardRepository implements InspirationBoardRepository {
  creates: Array<{ tenantId: string; input: CreateInspirationBoardInput }> = []
  addCalls: Array<{ tenantId: string; boardId: string; inspirationId: string }> = []
  removeCalls: Array<{ tenantId: string; boardId: string; inspirationId: string }> = []

  async create(tenantId: string, input: CreateInspirationBoardInput): Promise<{ boardId: string }> {
    this.creates.push({ tenantId, input })
    return { boardId: 'board_1' }
  }
  async list(): Promise<InspirationBoardSummary[]> {
    return []
  }
  async getDetail(): Promise<InspirationBoardDetail | null> {
    return null
  }
  async addItem(tenantId: string, boardId: string, inspirationId: string): Promise<void> {
    this.addCalls.push({ tenantId, boardId, inspirationId })
  }
  async removeItem(tenantId: string, boardId: string, inspirationId: string): Promise<void> {
    this.removeCalls.push({ tenantId, boardId, inspirationId })
  }
}

describe('inspiration board service', () => {
  it('requires inspiration.write to create a board', async () => {
    const repo = new CapturingBoardRepository()
    const service = new InspirationBoardService(repo, new MemoryAuditSink())
    await expect(service.create(viewer, { name: '方向板' })).rejects.toBeInstanceOf(ForbiddenError)
    expect(repo.creates).toHaveLength(0)
  })

  it('creates a board with tenant scope, trims name, and audits', async () => {
    const repo = new CapturingBoardRepository()
    const audit = new MemoryAuditSink()
    const service = new InspirationBoardService(repo, audit)

    const result = await service.create(owner, { name: '  夏季宠物包  ', note: '  高端方向  ' })

    expect(result).toEqual({ boardId: 'board_1' })
    expect(repo.creates[0]?.tenantId).toBe(owner.tenantId)
    expect(repo.creates[0]?.input).toEqual({ name: '夏季宠物包', note: '高端方向' })
    expect(audit.events[0]?.action).toBe('inspiration-board.create')
    expect(audit.events[0]?.tenantId).toBe(owner.tenantId)
  })

  it('rejects an empty board name before touching the repository', async () => {
    const repo = new CapturingBoardRepository()
    const service = new InspirationBoardService(repo, new MemoryAuditSink())
    await expect(service.create(owner, { name: '   ' })).rejects.toThrow('灵感板名称不能为空')
    expect(repo.creates).toHaveLength(0)
  })

  it('adds an item with tenant scope and audits', async () => {
    const repo = new CapturingBoardRepository()
    const audit = new MemoryAuditSink()
    const service = new InspirationBoardService(repo, audit)

    await service.addItem(owner, 'board_1', 'insp_1')

    expect(repo.addCalls[0]).toEqual({ tenantId: owner.tenantId, boardId: 'board_1', inspirationId: 'insp_1' })
    expect(audit.events[0]?.action).toBe('inspiration-board.add-item')
  })

  it('requires inspiration.write to remove an item', async () => {
    const repo = new CapturingBoardRepository()
    const service = new InspirationBoardService(repo, new MemoryAuditSink())
    await expect(service.removeItem(viewer, 'board_1', 'insp_1')).rejects.toBeInstanceOf(ForbiddenError)
    expect(repo.removeCalls).toHaveLength(0)
  })

  it('rejects blank ids on item mutations', async () => {
    const repo = new CapturingBoardRepository()
    const service = new InspirationBoardService(repo, new MemoryAuditSink())
    await expect(service.addItem(owner, 'board_1', '  ')).rejects.toThrow('均不能为空')
    expect(repo.addCalls).toHaveLength(0)
  })
})
