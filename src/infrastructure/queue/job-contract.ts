export const queueName = 'pet-rnd'

export const jobTypes = [
  'source.discover',
  'source.fetch-product',
  'ai.analyze-reference',
  'ai.generate-concept',
  'ai.generate-3d-visual',
  'ai.analyze-product',
  'asset.export',
] as const

export type JobType = (typeof jobTypes)[number]

export interface TenantJob<TPayload extends Readonly<Record<string, unknown>> = Readonly<Record<string, unknown>>> {
  tenantId: string
  idempotencyKey: string
  payload: TPayload
}

export function assertTenantJob(job: TenantJob): void {
  if (!job.tenantId.trim()) throw new Error('任务缺少 tenantId')
  if (!job.idempotencyKey.trim()) throw new Error('任务缺少幂等键')
}

export function jobDeduplicationId(type: JobType, job: TenantJob): string {
  assertTenantJob(job)
  return [
    job.tenantId,
    type,
    job.idempotencyKey,
  ].map((part) => part.replaceAll(':', '_')).join('__')
}
