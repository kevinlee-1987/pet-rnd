import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AuditEvent, AuditSink } from '@/infrastructure/audit/audit-event'
import type {
  ObjectStorage,
  PutObjectInput,
  SignedUpload,
  StoredObject,
} from '@/infrastructure/storage/object-storage'
import { RemoteVisual3DProvider } from '@/modules/visual-3d/infrastructure/remote-visual-3d-provider'
import { createTenant3DResolver } from '@/modules/ai-providers/application/resolve-3d-provider'
import type { JobRecordRepository } from '@/infrastructure/jobs/job-record-repository'
import type { JobQueue } from '@/infrastructure/queue/bullmq-job-queue'
import type { TenantJob } from '@/infrastructure/queue/job-contract'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { ForbiddenError } from '@/modules/identity/domain/auth-errors'
import { EnqueueVisual3DGenerationUseCase } from '@/modules/visual-3d/application/enqueue-visual-3d-generation'
import { SelectVisual3DUseCase } from '@/modules/visual-3d/application/select-visual-3d'
import type {
  CreateVisual3DInput,
  Visual3DRepository,
  Visual3DSummary,
} from '@/modules/visual-3d/domain/visual-3d'
import { MockVisual3DProvider } from '@/modules/visual-3d/infrastructure/mock-visual-3d-provider'

const owner: AuthContext = { tenantId: 'tenant_1', userId: 'user_1', role: 'OWNER' }
const viewer: AuthContext = { tenantId: 'tenant_1', userId: 'user_v', role: 'VIEWER' }

class MemoryAuditSink implements AuditSink {
  readonly events: AuditEvent[] = []
  async record(event: AuditEvent): Promise<void> {
    this.events.push(event)
  }
}

class FakeVisual3DRepository implements Visual3DRepository {
  conceptVersionOk = true
  creates: Array<{ tenantId: string; input: CreateVisual3DInput }> = []
  selectCalls: Array<{ tenantId: string; id: string }> = []

  async conceptVersionExists(): Promise<boolean> {
    return this.conceptVersionOk
  }
  async create(tenantId: string, input: CreateVisual3DInput): Promise<{ id: string }> {
    this.creates.push({ tenantId, input })
    return { id: 'visual_1' }
  }
  async markGenerating(): Promise<void> {}
  async markReady(): Promise<void> {}
  async markFailed(): Promise<void> {}
  async listByConceptVersion(): Promise<Visual3DSummary[]> {
    return []
  }
  async setSelected(tenantId: string, id: string): Promise<void> {
    this.selectCalls.push({ tenantId, id })
  }
}

function fakeJobRecords(): JobRecordRepository {
  return {
    async upsertQueuedJob(type, job) {
      return { id: 'jobrec_1', tenantId: job.tenantId, type, idempotencyKey: job.idempotencyKey }
    },
    async markRunning() {},
    async markDone() {},
    async markFailed() {},
  }
}

describe('enqueue 3d visual generation', () => {
  it('requires concept.generate capability', async () => {
    const repo = new FakeVisual3DRepository()
    const useCase = new EnqueueVisual3DGenerationUseCase(repo, fakeJobRecords(), { async enqueue() { return 'q' } }, new MemoryAuditSink())
    await expect(
      useCase.execute(viewer, { conceptVersionId: 'cv_1', prompt: 'p' }),
    ).rejects.toBeInstanceOf(ForbiddenError)
    expect(repo.creates).toHaveLength(0)
  })

  it('rejects when the concept version does not belong to the tenant', async () => {
    const repo = new FakeVisual3DRepository()
    repo.conceptVersionOk = false
    const useCase = new EnqueueVisual3DGenerationUseCase(repo, fakeJobRecords(), { async enqueue() { return 'q' } }, new MemoryAuditSink())
    await expect(
      useCase.execute(owner, { conceptVersionId: 'cv_x', prompt: 'p' }),
    ).rejects.toThrow('概念版本不存在或不属于当前租户')
  })

  it('creates a QUEUED record and enqueues the generation job with tenant scope', async () => {
    const repo = new FakeVisual3DRepository()
    const audit = new MemoryAuditSink()
    const queued: Array<{ type: string; job: TenantJob }> = []
    const queue: JobQueue = {
      async enqueue(type, job) {
        queued.push({ type, job })
        return 'queue_1'
      },
    }
    const useCase = new EnqueueVisual3DGenerationUseCase(repo, fakeJobRecords(), queue, audit)

    const result = await useCase.execute(owner, { conceptVersionId: 'cv_1', prompt: '  哑光深灰  ' })

    expect(result).toEqual({ visual3DId: 'visual_1', jobRecordId: 'jobrec_1', queueJobId: 'queue_1' })
    expect(repo.creates[0]?.tenantId).toBe(owner.tenantId)
    expect(repo.creates[0]?.input.prompt).toBe('哑光深灰')
    expect(repo.creates[0]?.input.actorId).toBe(owner.userId)
    expect(queued[0]?.type).toBe('ai.generate-3d-visual')
    expect(queued[0]?.job.tenantId).toBe(owner.tenantId)
    expect(queued[0]?.job.idempotencyKey).toBe('visual-3d:visual_1')
    expect(queued[0]?.job.payload).toMatchObject({ visual3DId: 'visual_1', conceptVersionId: 'cv_1' })
    expect(audit.events[0]?.action).toBe('visual-3d.enqueue')
  })

  it('rejects an empty prompt', async () => {
    const repo = new FakeVisual3DRepository()
    const useCase = new EnqueueVisual3DGenerationUseCase(repo, fakeJobRecords(), { async enqueue() { return 'q' } }, new MemoryAuditSink())
    await expect(useCase.execute(owner, { conceptVersionId: 'cv_1', prompt: '   ' })).rejects.toThrow(
      '提示词不能为空',
    )
  })
})

describe('select 3d visual', () => {
  it('requires concept.generate and delegates to the repository', async () => {
    const repo = new FakeVisual3DRepository()
    const audit = new MemoryAuditSink()
    const useCase = new SelectVisual3DUseCase(repo, audit)

    await expect(useCase.execute(viewer, 'visual_1')).rejects.toBeInstanceOf(ForbiddenError)

    await useCase.execute(owner, 'visual_1')
    expect(repo.selectCalls[0]).toEqual({ tenantId: owner.tenantId, id: 'visual_1' })
    expect(audit.events[0]?.action).toBe('visual-3d.select')
  })
})

describe('mock 3d visual provider', () => {
  it('produces multi-angle renders partitioned under ai-3d-concept, and visual-only material presets', async () => {
    const provider = new MockVisual3DProvider()
    const result = await provider.generate({
      tenantId: 'tenant_1',
      visual3DId: 'visual_1',
      conceptVersionId: 'cv_1',
      prompt: 'p',
      promptVersion: 'visual-3d/v1',
    })

    expect(result.renders.length).toBeGreaterThanOrEqual(3)
    for (const render of result.renders) {
      // 存储 key 必须落在租户的 ai-3d-concept 分区，与工程文件分区隔离。
      expect(render.storageKey.startsWith('tenants/tenant_1/ai-3d-concept/')).toBe(true)
    }
    // 视觉材质预设仅含观感字段（name/finish/color），不含任何工程材料 id/code，天然与材料库解耦。
    for (const preset of result.materialPresets) {
      expect(Object.keys(preset).sort()).toEqual(['color', 'finish', 'name'])
    }
    expect(result.provider).toBe('mock-visual-3d')
    expect(result.cost).toBe('0.0200')
  })
})

class FakeStorage implements ObjectStorage {
  readonly puts: PutObjectInput[] = []
  async putObject(input: PutObjectInput): Promise<StoredObject> {
    this.puts.push(input)
    return { key: `tenants/${input.tenantId}/${input.keySuffix}` }
  }
  async getSignedReadUrl(): Promise<string> {
    return 'read-url'
  }
  async getSignedWriteUrl(): Promise<SignedUpload> {
    return { key: 'k', url: 'write-url' }
  }
  async deleteObject(): Promise<void> {}
}

describe('remote 3d visual provider (真实生成)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('创建→轮询成功→下载预览图上传到 ai-3d-concept 分区', async () => {
    vi.stubGlobal('fetch', async (input: string | { url: string }) => {
      const url = typeof input === 'string' ? input : input.url
      if (url.includes('/task/tk_1')) {
        return new Response(
          JSON.stringify({ data: { status: 'success', output: { rendered_image: 'http://img/preview.png', pbr_model: 'http://m/x.glb' } } }),
          { status: 200 },
        )
      }
      if (url.endsWith('/task')) {
        return new Response(JSON.stringify({ data: { task_id: 'tk_1' } }), { status: 200 })
      }
      if (url.startsWith('http://img/')) {
        return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'image/png' } })
      }
      return new Response('nope', { status: 404 })
    })

    const storage = new FakeStorage()
    const provider = new RemoteVisual3DProvider(
      { provider: 'tripo', model: 'v2.5-20250123', apiKey: 'k', baseUrl: null },
      storage,
      0,
    )
    const result = await provider.generate({
      tenantId: 'tenant_1',
      visual3DId: 'v9',
      conceptVersionId: 'cv_1',
      prompt: '哑光深灰宠物包',
      promptVersion: 'visual-3d/v1',
    })

    expect(result.provider).toBe('remote-3d:tripo')
    expect(result.renders).toHaveLength(1)
    expect(storage.puts[0]?.keySuffix).toBe('ai-3d-concept/v9/render-0.png')
    expect(result.renders[0]?.storageKey).toBe('tenants/tenant_1/ai-3d-concept/v9/render-0.png')
  })

  it('任务失败时抛错', async () => {
    vi.stubGlobal('fetch', async (input: string | { url: string }) => {
      const url = typeof input === 'string' ? input : input.url
      if (url.includes('/task/tk_1')) {
        return new Response(JSON.stringify({ data: { status: 'failed' } }), { status: 200 })
      }
      return new Response(JSON.stringify({ data: { task_id: 'tk_1' } }), { status: 200 })
    })
    const provider = new RemoteVisual3DProvider(
      { provider: 'tripo', model: 'm', apiKey: 'k', baseUrl: null },
      new FakeStorage(),
      0,
    )
    await expect(
      provider.generate({ tenantId: 't', visual3DId: 'v', conceptVersionId: 'cv', prompt: 'p', promptVersion: 'v1' }),
    ).rejects.toThrow('未成功')
  })
})

describe('three_d 能力 resolver', () => {
  const repoWith = (resolved: unknown) =>
    ({ resolveCapability: async () => resolved }) as unknown as Parameters<typeof createTenant3DResolver>[0]

  it('无绑定回退 mock', async () => {
    const resolve = createTenant3DResolver(repoWith(null), new FakeStorage())
    expect((await resolve('t')).provider).toBe('mock-visual-3d')
  })

  it('有绑定用真实 provider', async () => {
    const resolve = createTenant3DResolver(
      repoWith({ provider: 'tripo', model: 'm', apiKey: 'k', baseUrl: null }),
      new FakeStorage(),
    )
    expect((await resolve('t')).provider).toBe('remote-3d:tripo')
  })
})
