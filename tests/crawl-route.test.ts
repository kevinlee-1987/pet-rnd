import { afterEach, describe, expect, it, vi } from 'vitest'
import { crawlAuthOk, crawlTenantId, OPTIONS } from '@/app/api/crawl/next/route'

function req(token?: string): Request {
  return new Request('http://x/api/crawl/next', {
    method: 'POST',
    headers: token ? { 'x-ingest-token': token } : {},
  })
}

describe('crawl 路由令牌鉴权(轻量集成)', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('未配令牌 + 开发态:放行', () => {
    vi.stubEnv('INGEST_TOKEN', '')
    vi.stubEnv('NODE_ENV', 'development')
    expect(crawlAuthOk(req())).toBe(true)
  })

  it('未配令牌 + 生产态:拒绝', () => {
    vi.stubEnv('INGEST_TOKEN', '')
    vi.stubEnv('NODE_ENV', 'production')
    expect(crawlAuthOk(req())).toBe(false)
  })

  it('配了令牌:必须精确匹配', () => {
    vi.stubEnv('INGEST_TOKEN', 'secret')
    vi.stubEnv('NODE_ENV', 'production')
    expect(crawlAuthOk(req('secret'))).toBe(true)
    expect(crawlAuthOk(req('wrong'))).toBe(false)
    expect(crawlAuthOk(req())).toBe(false)
  })

  it('crawlTenantId:INGEST_TENANT_ID 优先,否则 DEV_TENANT_ID,再否则默认', () => {
    vi.stubEnv('INGEST_TENANT_ID', 'tenant_x')
    expect(crawlTenantId()).toBe('tenant_x')
    vi.stubEnv('INGEST_TENANT_ID', '')
    vi.stubEnv('DEV_TENANT_ID', 'tenant_dev')
    expect(crawlTenantId()).toBe('tenant_dev')
    vi.stubEnv('DEV_TENANT_ID', '')
    expect(crawlTenantId()).toBe('tenant_dev_pet_rnd')
  })

  it('OPTIONS 预检返回 204 + CORS 头', () => {
    const res = OPTIONS()
    expect(res.status).toBe(204)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*')
    expect(res.headers.get('Access-Control-Allow-Methods')).toContain('POST')
  })
})
