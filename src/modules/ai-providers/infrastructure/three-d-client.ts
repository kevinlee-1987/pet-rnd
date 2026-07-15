/**
 * 3D 生成厂商客户端（Tripo / Meshy）。文生 3D 是异步任务：创建 → 轮询 → 取预览图/模型 URL。
 * 目前接 Tripo v2、Meshy v2；Rodin/自定义留待补。无 key 环境下不会真正运行，仅供绑定后端到端。
 */
import type { AiProviderId } from '../domain/ai-provider'

const CREATE_TIMEOUT_MS = 30_000
const POLL_TIMEOUT_MS = 15_000

export interface ThreeDRuntime {
  provider: AiProviderId
  model: string
  apiKey: string
  baseUrl?: string | null
}

export type ThreeDTaskStatus = 'pending' | 'running' | 'success' | 'failed'

export interface ThreeDTaskResult {
  status: ThreeDTaskStatus
  progress?: number
  /** 预览渲染图 URL（用于落库为多角度视觉资产）。 */
  previewImageUrls: string[]
  /** 生成的模型文件 URL（glb 等，仅记录，不作工程用途）。 */
  modelUrl?: string
  error?: string
  cost?: string
}

function base(rt: ThreeDRuntime, fallback: string): string {
  return (rt.baseUrl?.trim() || fallback).replace(/\/$/, '')
}

function authHeaders(rt: ThreeDRuntime): Record<string, string> {
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${rt.apiKey}` }
}

// ---------- 创建任务 ----------

export async function create3DTask(rt: ThreeDRuntime, prompt: string): Promise<string> {
  if (rt.provider === 'tripo') {
    const res = await fetch(`${base(rt, 'https://api.tripo3d.ai/v2/openapi')}/task`, {
      method: 'POST',
      headers: authHeaders(rt),
      body: JSON.stringify({ type: 'text_to_model', model_version: rt.model, prompt }),
      signal: AbortSignal.timeout(CREATE_TIMEOUT_MS),
    })
    if (!res.ok) throw new Error(`tripo 建任务 ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`)
    const data = (await res.json()) as { data?: { task_id?: string } }
    const id = data.data?.task_id
    if (!id) throw new Error('tripo 建任务未返回 task_id')
    return id
  }

  if (rt.provider === 'meshy') {
    const res = await fetch(`${base(rt, 'https://api.meshy.ai/openapi/v2')}/text-to-3d`, {
      method: 'POST',
      headers: authHeaders(rt),
      body: JSON.stringify({ mode: 'preview', prompt, art_style: 'realistic' }),
      signal: AbortSignal.timeout(CREATE_TIMEOUT_MS),
    })
    if (!res.ok) throw new Error(`meshy 建任务 ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`)
    const data = (await res.json()) as { result?: string }
    if (!data.result) throw new Error('meshy 建任务未返回 result')
    return data.result
  }

  throw new Error(`${rt.provider} 暂不支持文生 3D（当前支持 tripo / meshy）`)
}

// ---------- 轮询任务 ----------

export async function poll3DTask(rt: ThreeDRuntime, taskId: string): Promise<ThreeDTaskResult> {
  if (rt.provider === 'tripo') {
    const res = await fetch(`${base(rt, 'https://api.tripo3d.ai/v2/openapi')}/task/${taskId}`, {
      headers: authHeaders(rt),
      signal: AbortSignal.timeout(POLL_TIMEOUT_MS),
    })
    if (!res.ok) throw new Error(`tripo 查任务 ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`)
    const data = (await res.json()) as {
      data?: { status?: string; progress?: number; output?: { rendered_image?: string; model?: string; pbr_model?: string } }
    }
    const d = data.data ?? {}
    const preview = d.output?.rendered_image
    return {
      status: mapTripoStatus(d.status),
      progress: d.progress,
      previewImageUrls: preview ? [preview] : [],
      modelUrl: d.output?.pbr_model ?? d.output?.model,
    }
  }

  if (rt.provider === 'meshy') {
    const res = await fetch(`${base(rt, 'https://api.meshy.ai/openapi/v2')}/text-to-3d/${taskId}`, {
      headers: authHeaders(rt),
      signal: AbortSignal.timeout(POLL_TIMEOUT_MS),
    })
    if (!res.ok) throw new Error(`meshy 查任务 ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`)
    const data = (await res.json()) as {
      status?: string
      progress?: number
      thumbnail_url?: string
      model_urls?: { glb?: string }
      task_error?: { message?: string }
    }
    return {
      status: mapMeshyStatus(data.status),
      progress: data.progress,
      previewImageUrls: data.thumbnail_url ? [data.thumbnail_url] : [],
      modelUrl: data.model_urls?.glb,
      error: data.task_error?.message,
    }
  }

  throw new Error(`${rt.provider} 暂不支持文生 3D`)
}

function mapTripoStatus(s: string | undefined): ThreeDTaskStatus {
  if (s === 'success') return 'success'
  if (s === 'failed' || s === 'cancelled' || s === 'unknown') return 'failed'
  if (s === 'running') return 'running'
  return 'pending'
}

function mapMeshyStatus(s: string | undefined): ThreeDTaskStatus {
  if (s === 'SUCCEEDED') return 'success'
  if (s === 'FAILED' || s === 'CANCELED') return 'failed'
  if (s === 'IN_PROGRESS') return 'running'
  return 'pending'
}

// ---------- 连通测试 ----------

export async function test3DConnectivity(rt: ThreeDRuntime): Promise<{ ok: boolean; latencyMs?: number; error?: string }> {
  const t = Date.now()
  try {
    const url =
      rt.provider === 'tripo'
        ? `${base(rt, 'https://api.tripo3d.ai/v2/openapi')}/user/balance`
        : rt.provider === 'meshy'
          ? `${base(rt, 'https://api.meshy.ai/openapi/v2').replace(/\/v2$/, '/v1')}/balance`
          : null
    if (!url) return { ok: false, error: `${rt.provider} 暂未接入连通测试` }
    const res = await fetch(url, { headers: authHeaders(rt), signal: AbortSignal.timeout(POLL_TIMEOUT_MS) })
    if (!res.ok) return { ok: false, error: `${rt.provider} ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}` }
    return { ok: true, latencyMs: Date.now() - t }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}
