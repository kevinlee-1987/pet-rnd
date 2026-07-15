import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AuditEvent, AuditSink } from '@/infrastructure/audit/audit-event'
import type {
  ObjectStorage,
  PutObjectInput,
  SignedUpload,
  StoredObject,
} from '@/infrastructure/storage/object-storage'
import { RemoteDesignAiProvider } from '@/modules/knowledge-ai/infrastructure/remote-design-ai-provider'
import { createTenantImageResolver } from '@/modules/ai-providers/application/resolve-image-provider'
import type { JobRecordRepository } from '@/infrastructure/jobs/job-record-repository'
import type { JobQueue } from '@/infrastructure/queue/bullmq-job-queue'
import type { TenantJob } from '@/infrastructure/queue/job-contract'
import type { AuthContext } from '@/modules/identity/domain/auth-context'
import { ForbiddenError } from '@/modules/identity/domain/auth-errors'
import { EnqueueConceptImageUseCase } from '@/modules/knowledge-ai/application/enqueue-concept-image'
import { ConceptImageHandler } from '@/workers/knowledge-ai/concept-image-handler'
import { MockDesignAiProvider } from '@/modules/knowledge-ai/infrastructure/mock-design-ai-provider'
import type {
  ConceptImageRepository,
  ConceptImageView,
  GeneratedConceptImage,
} from '@/modules/knowledge-ai/domain/concept-image'

const owner: AuthContext = { tenantId: 'tenant_1', userId: 'user_1', role: 'OWNER' }
const viewer: AuthContext = { tenantId: 'tenant_1', userId: 'user_v', role: 'VIEWER' }

class MemoryAuditSink implements AuditSink {
  readonly events: AuditEvent[] = []
  async record(event: AuditEvent): Promise<void> {
    this.events.push(event)
  }
}

class FakeConceptImageRepository implements ConceptImageRepository {
  conceptVersionOk = true
  saved: Array<{ tenantId: string; conceptVersionId: string; image: GeneratedConceptImage; actorId: string }> = []

  async conceptVersionExists(): Promise<boolean> {
    return this.conceptVersionOk
  }
  async saveGeneratedImage(
    tenantId: string,
    conceptVersionId: string,
    image: GeneratedConceptImage,
    actorId: string,
  ): Promise<{ assetId: string }> {
    this.saved.push({ tenantId, conceptVersionId, image, actorId })
    return { assetId: `asset_${this.saved.length}` }
  }
  async listByConceptVersion(): Promise<ConceptImageView[]> {
    return []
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

describe('enqueue concept image', () => {
  it('requires concept.generate capability', async () => {
    const repo = new FakeConceptImageRepository()
    const useCase = new EnqueueConceptImageUseCase(repo, fakeJobRecords(), { async enqueue() { return 'q' } }, new MemoryAuditSink())
    await expect(useCase.execute(viewer, { conceptVersionId: 'cv_1', prompt: 'p' })).rejects.toBeInstanceOf(
      ForbiddenError,
    )
  })

  it('rejects when the concept version is not in the tenant', async () => {
    const repo = new FakeConceptImageRepository()
    repo.conceptVersionOk = false
    const useCase = new EnqueueConceptImageUseCase(repo, fakeJobRecords(), { async enqueue() { return 'q' } }, new MemoryAuditSink())
    await expect(useCase.execute(owner, { conceptVersionId: 'cv_x', prompt: 'p' })).rejects.toThrow(
      '概念版本不存在或不属于当前租户',
    )
  })

  it('enqueues ai.generate-concept with tenant scope and actor in payload', async () => {
    const repo = new FakeConceptImageRepository()
    const audit = new MemoryAuditSink()
    const queued: Array<{ type: string; job: TenantJob }> = []
    const queue: JobQueue = {
      async enqueue(type, job) {
        queued.push({ type, job })
        return 'queue_1'
      },
    }
    const useCase = new EnqueueConceptImageUseCase(repo, fakeJobRecords(), queue, audit)

    const result = await useCase.execute(owner, { conceptVersionId: 'cv_1', prompt: '圆润宠物包' })

    expect(result).toMatchObject({ jobRecordId: 'jobrec_1', queueJobId: 'queue_1' })
    expect(queued[0]?.type).toBe('ai.generate-concept')
    expect(queued[0]?.job.tenantId).toBe(owner.tenantId)
    expect(queued[0]?.job.payload).toMatchObject({ conceptVersionId: 'cv_1', actorId: owner.userId })
    expect(audit.events[0]?.action).toBe('concept-image.enqueue')
  })
})

describe('concept image worker handler', () => {
  it('generates images and persists each as a GENERATED asset under the version', async () => {
    const repo = new FakeConceptImageRepository()
    const audit = new MemoryAuditSink()
    const provider = new MockDesignAiProvider()
    const aiCalls: Array<{ capability: string; provider: string; model: string }> = []
    const handler = new ConceptImageHandler({
      images: repo,
      resolveProvider: async () => provider,
      auditSink: audit,
      aiCallLog: { async record(r) { aiCalls.push(r) } },
    })

    const result = await handler.handle({
      name: 'ai.generate-concept',
      data: {
        tenantId: owner.tenantId,
        idempotencyKey: 'concept-image:cv_1:p',
        payload: { conceptVersionId: 'cv_1', prompt: 'p', promptVersion: 'concept-image/v1', actorId: owner.userId },
      },
    })

    expect(result).toEqual({ conceptVersionId: 'cv_1', generated: 2 })
    expect(repo.saved).toHaveLength(2)
    expect(repo.saved[0]?.tenantId).toBe(owner.tenantId)
    expect(repo.saved[0]?.conceptVersionId).toBe('cv_1')
    expect(repo.saved[0]?.actorId).toBe(owner.userId)
    expect(audit.events[0]?.action).toBe('concept-image.generated')
    expect(audit.events[0]?.metadata).toMatchObject({ generated: 2 })
    // AI 调用记录:留痕 image 能力 + 模型。
    expect(aiCalls[0]).toMatchObject({ capability: 'image', model: 'mock-design-v1' })
  })
})

describe('mock design ai provider', () => {
  it('returns generated concept assets with a model and parameters', async () => {
    const provider = new MockDesignAiProvider()
    const assets = await provider.generateConcept({ tenantId: 't', promptVersion: 'v1', references: [] })
    expect(assets.length).toBeGreaterThanOrEqual(2)
    for (const asset of assets) {
      expect(asset.model).toBe('mock-design-v1')
      expect(asset.mimeType).toBe('image/png')
      expect(typeof asset.providerAssetId).toBe('string')
    }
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

describe('remote design ai provider (真实生图)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('生成字节并上传到 concept-image 分区，key 与 repo 推导一致', async () => {
    const b64 = Buffer.from('img-bytes').toString('base64')
    vi.stubGlobal('fetch', async () =>
      new Response(JSON.stringify({ data: [{ b64_json: b64 }] }), { status: 200 }),
    )
    const storage = new FakeStorage()
    const provider = new RemoteDesignAiProvider(
      { provider: 'openai', model: 'gpt-image-1', apiKey: 'k', baseUrl: null },
      storage,
      1,
    )
    const assets = await provider.generateConcept({
      tenantId: 't1',
      conceptVersionId: 'cv_9',
      prompt: '圆润宠物包',
      promptVersion: 'v1',
      references: [],
    })
    expect(assets).toHaveLength(1)
    expect(storage.puts).toHaveLength(1)
    // 上传 keySuffix 必须与 PrismaConceptImageRepository 的 <providerAssetId>.png 推导一致。
    expect(storage.puts[0]?.keySuffix).toBe(`concept-image/cv_9/${assets[0]?.providerAssetId}.png`)
    expect(storage.puts[0]?.tenantId).toBe('t1')
    expect(assets[0]?.model).toBe('openai:gpt-image-1')
  })

  it('缺 prompt 或 conceptVersionId 抛错', async () => {
    const provider = new RemoteDesignAiProvider(
      { provider: 'openai', model: 'm', apiKey: 'k', baseUrl: null },
      new FakeStorage(),
      1,
    )
    await expect(
      provider.generateConcept({ tenantId: 't', promptVersion: 'v', references: [] }),
    ).rejects.toThrow('prompt')
  })
})

describe('image 能力 resolver', () => {
  const repoWith = (resolved: unknown) =>
    ({ resolveCapability: async () => resolved }) as unknown as Parameters<typeof createTenantImageResolver>[0]

  it('无绑定回退 mock', async () => {
    const resolve = createTenantImageResolver(repoWith(null), new FakeStorage())
    expect((await resolve('t')).provider).toBe('mock-design-ai')
  })

  it('有绑定用真实 provider', async () => {
    const resolve = createTenantImageResolver(
      repoWith({ provider: 'openai', model: 'm', apiKey: 'k', baseUrl: null }),
      new FakeStorage(),
    )
    expect((await resolve('t')).provider).toBe('remote-design-ai')
  })
})
