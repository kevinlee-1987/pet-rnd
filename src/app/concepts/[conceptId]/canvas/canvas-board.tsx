'use client'

import Link from 'next/link'
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import {
  addEdge,
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useOnSelectionChange,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import type { CanvasGraph } from '@/modules/innovation/domain/concept-canvas'
import { MaterialPicker, type RefItem } from './material-picker'

// ---- 自定义节点 -----------------------------------------------------------

/** 便签：自由文本，双端可连线。textarea 加 nodrag 让选字不触发拖拽。 */
function NoteNode({ id, data, selected }: NodeProps) {
  const { updateNodeData } = useReactFlow()
  const text = typeof data.text === 'string' ? data.text : ''
  return (
    <div
      className={
        'w-52 rounded-xl border bg-amber-50 p-2 shadow-card transition ' +
        (selected ? 'border-brand ring-2 ring-brand/30' : 'border-amber-200')
      }
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-amber-300 !bg-amber-100" />
      <textarea
        value={text}
        onChange={(e) => updateNodeData(id, { ...data, text: e.target.value })}
        placeholder="便签：需求 / 卖点 / 材质…"
        rows={3}
        className="nodrag w-full resize-none bg-transparent text-xs leading-5 text-amber-900 outline-none placeholder:text-amber-400"
      />
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-amber-300 !bg-amber-100" />
    </div>
  )
}

/** 参考图：引用产品库/灵感板的图。画廊瓦片,hover 就地「出变体」。 */
function RefNode({ id, data, selected }: NodeProps) {
  const ctx = useContext(CanvasCtx)
  const d = data as { imageUrl?: string; title?: string }
  return (
    <div
      className={
        'group relative w-56 overflow-hidden rounded-2xl border bg-sand-surface shadow-card transition ' +
        (selected ? 'border-brand ring-2 ring-brand/30' : 'border-line hover:border-line-strong')
      }
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-line-strong !bg-sand-chip" />
      {d.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={d.imageUrl} alt={d.title ?? '参考图'} className="block aspect-square w-full object-cover" />
      ) : (
        <div className="grid aspect-square w-full place-items-center bg-sand-s2 text-[11px] text-ink-faint">参考图</div>
      )}
      {d.title ? <p className="truncate px-2.5 py-2 text-[11px] text-ink-dim">{d.title}</p> : null}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          ctx.onVariations(id)
        }}
        className="nodrag absolute right-2 top-2 rounded-full bg-brand px-2.5 py-1 text-[11px] font-semibold text-white opacity-0 shadow-card transition hover:bg-brand-ink group-hover:opacity-100"
      >
        🎨 出变体
      </button>
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-line-strong !bg-sand-chip" />
    </div>
  )
}

/** AI 概念图节点：pending 时轮询该版本的概念图，出现 baseline 之外的新图即落定。
 *  概念图行只在 worker 生成完成时写入，故「新 assetId」即本次就绪结果。 */
function ConceptImageNode({ id, data, selected }: NodeProps) {
  const { updateNodeData } = useReactFlow()
  const ctx = useContext(CanvasCtx)
  const d = data as {
    imageUrl?: string
    assetId?: string
    pending?: boolean
    failed?: boolean
    versionId?: string
    baseline?: string[]
    slot?: number
    prompt?: string
  }
  const isHttp = typeof d.imageUrl === 'string' && /^https?:\/\//.test(d.imageUrl)

  useEffect(() => {
    if (!d.pending || !d.versionId) return
    const baseline = new Set(d.baseline ?? [])
    const slot = d.slot ?? 0
    let tries = 0
    let done = false
    const timer = setInterval(async () => {
      tries += 1
      try {
        const res = await fetch(`/api/concept-images?conceptVersionId=${d.versionId}`)
        const json = (await res.json()) as {
          data?: { images?: { assetId: string; storageKey: string | null; createdAt: string }[] }
        }
        // 变体并列:按 createdAt 升序给 baseline 之外的新图稳定排序,本节点认领第 slot 张，
        // 各变体节点认领不同 slot，互不抢图。
        const fresh = (json.data?.images ?? [])
          .filter((im) => !baseline.has(im.assetId))
          .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
        const mine = fresh[slot]
        if (mine) {
          done = true
          clearInterval(timer)
          updateNodeData(id, { ...d, pending: false, imageUrl: mine.storageKey ?? undefined, assetId: mine.assetId })
        }
      } catch {
        /* 下一轮再试 */
      }
      if (!done && tries >= 24) {
        clearInterval(timer)
        updateNodeData(id, { ...d, pending: false, failed: true })
      }
    }, 2500)
    return () => clearInterval(timer)
    // 仅在 pending/versionId 变化时重建轮询；d/updateNodeData 稳定引用不入依赖。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.pending, d.versionId, id])

  return (
    <div
      className={
        'group relative w-56 overflow-hidden rounded-2xl border bg-sand-surface shadow-card transition ' +
        (selected ? 'border-brand ring-2 ring-brand/30' : 'border-brand/30')
      }
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-brand/40 !bg-brand-soft" />
      {d.pending ? (
        <div className="grid aspect-square w-full place-items-center bg-gradient-to-br from-brand-soft to-sand-chip">
          <span className="animate-pulse text-[11px] text-brand">AI 生成中…</span>
        </div>
      ) : d.failed ? (
        <div className="grid aspect-square w-full place-items-center bg-sand-s2 text-center text-[11px] text-ink-faint">
          生成超时
          <br />
          可删除重试
        </div>
      ) : isHttp ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={d.imageUrl} alt="AI 概念图" className="block aspect-square w-full object-cover" />
      ) : (
        <div className="grid aspect-square w-full place-items-center bg-gradient-to-br from-sand-chip to-brand-soft text-[11px] text-brand">
          AI 概念图
        </div>
      )}
      <p className="truncate px-2.5 py-2 text-[10px] text-ink-dim">{d.prompt ? `🎨 ${d.prompt}` : 'AI 概念图'}</p>
      {!d.pending && !d.failed ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            ctx.onVariations(id)
          }}
          className="nodrag absolute right-2 top-2 rounded-full bg-brand px-2.5 py-1 text-[11px] font-semibold text-white opacity-0 shadow-card transition hover:bg-brand-ink group-hover:opacity-100"
        >
          🎨 出变体
        </button>
      ) : null}
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-brand/40 !bg-brand-soft" />
    </div>
  )
}

/** AI 3D 视觉节点：3D 行入队即建(QUEUED)再转 READY,故先认领 baseline 外的新 id,
 *  再轮询该 id 直到 READY 取首帧渲染。视觉概念,不可用于工程与制造。 */
function Visual3DNode({ id, data, selected }: NodeProps) {
  const { updateNodeData } = useReactFlow()
  const d = data as {
    imageUrl?: string
    pending?: boolean
    failed?: boolean
    versionId?: string
    baseline?: string[]
    claimedId?: string
    prompt?: string
  }
  const isHttp = typeof d.imageUrl === 'string' && /^https?:\/\//.test(d.imageUrl)

  useEffect(() => {
    if (!d.pending || !d.versionId) return
    const baseline = new Set(d.baseline ?? [])
    let claimed = d.claimedId
    let tries = 0
    let done = false
    const timer = setInterval(async () => {
      tries += 1
      try {
        const res = await fetch(`/api/visual-3d?conceptVersionId=${d.versionId}`)
        const json = (await res.json()) as {
          data?: { visuals?: { id: string; status: string; renders?: { storageKey: string }[] }[] }
        }
        const visuals = json.data?.visuals ?? []
        if (!claimed) claimed = visuals.find((v) => !baseline.has(v.id))?.id
        const mine = claimed ? visuals.find((v) => v.id === claimed) : undefined
        if (mine?.status === 'READY') {
          done = true
          clearInterval(timer)
          updateNodeData(id, { ...d, pending: false, imageUrl: mine.renders?.[0]?.storageKey, claimedId: claimed })
        } else if (mine?.status === 'FAILED') {
          done = true
          clearInterval(timer)
          updateNodeData(id, { ...d, pending: false, failed: true })
        }
      } catch {
        /* 下一轮再试 */
      }
      if (!done && tries >= 24) {
        clearInterval(timer)
        updateNodeData(id, { ...d, pending: false, failed: true })
      }
    }, 2500)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.pending, d.versionId, id])

  return (
    <div
      className={
        'w-56 overflow-hidden rounded-2xl border bg-amber-50/60 shadow-card transition ' +
        (selected ? 'border-brand ring-2 ring-brand/30' : 'border-amber-200')
      }
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-amber-300 !bg-amber-100" />
      {d.pending ? (
        <div className="grid aspect-square w-full place-items-center bg-gradient-to-br from-amber-100 to-amber-50">
          <span className="animate-pulse text-[11px] text-amber-700">3D 生成中…</span>
        </div>
      ) : d.failed ? (
        <div className="grid aspect-square w-full place-items-center bg-amber-50 text-[11px] text-ink-faint">生成失败</div>
      ) : isHttp ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={d.imageUrl} alt="AI 3D 视觉" className="block aspect-square w-full object-cover" />
      ) : (
        <div className="grid aspect-square w-full place-items-center bg-gradient-to-br from-amber-100 to-amber-50 text-[11px] text-amber-700">
          AI 3D 视觉
        </div>
      )}
      <p className="truncate px-2 py-1.5 text-[10px] text-amber-800/80">{d.prompt ? `🧊 ${d.prompt}` : 'AI 3D 视觉'}</p>
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-amber-300 !bg-amber-100" />
    </div>
  )
}

// 画布内共享:概念状态(版本节点内联走状态机) + 从某张图就地出变体(图为主体的操作)。
const CanvasCtx = createContext<{
  conceptId: string
  status: string
  setStatus: (s: string) => void
  onVariations: (nodeId: string) => void
}>({
  conceptId: '',
  status: 'DRAFT',
  setStatus: () => {},
  onVariations: () => {},
})

const STATUS_LABELS: Record<string, string> = {
  DRAFT: '草稿',
  EVALUATING: '评审中',
  APPROVED: '已批准',
  REJECTED: '已否决',
  CONVERTED_TO_PROJECT: '已转项目',
}

/** 定版节点：把画布探索快照成的 ConceptVersion 落在图上，内联概念状态机。 */
function VersionNode({ data, selected }: NodeProps) {
  const ctx = useContext(CanvasCtx)
  const [busy, setBusy] = useState(false)
  const d = data as { version?: number }
  const canApprove = ctx.status === 'DRAFT' || ctx.status === 'EVALUATING'
  const approved = ctx.status === 'APPROVED' || ctx.status === 'CONVERTED_TO_PROJECT'

  async function approve() {
    setBusy(true)
    try {
      const res = await fetch(`/api/concepts/${ctx.conceptId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fastTo: 'APPROVED' }),
      })
      if (res.ok) ctx.setStatus('APPROVED')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className={
        'w-52 rounded-xl border-2 bg-sand-surface p-3 shadow-lift transition ' +
        (selected ? 'border-brand ring-2 ring-brand/30' : 'border-brand/50')
      }
    >
      <Handle type="target" position={Position.Left} className="!h-2.5 !w-2.5 !border-brand !bg-brand-soft" />
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-brand">📌 已定版 v{d.version ?? '?'}</span>
        <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] text-brand">{STATUS_LABELS[ctx.status] ?? ctx.status}</span>
      </div>
      <div className="mt-2.5 flex flex-col gap-1.5">
        {canApprove ? (
          <button
            type="button"
            onClick={approve}
            disabled={busy}
            className="nodrag rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-ink disabled:opacity-60"
          >
            {busy ? '推进中…' : '✓ 一键批准'}
          </button>
        ) : null}
        {approved ? (
          <a
            href={`/projects?conceptId=${ctx.conceptId}`}
            className="nodrag rounded-lg bg-brand px-3 py-1.5 text-center text-xs font-semibold text-white transition hover:bg-brand-ink"
          >
            转为开发项目 →
          </a>
        ) : null}
        {ctx.status === 'REJECTED' ? <span className="text-[11px] text-ink-faint">已否决</span> : null}
      </div>
      <Handle type="source" position={Position.Right} className="!h-2.5 !w-2.5 !border-brand !bg-brand-soft" />
    </div>
  )
}

const nodeTypes = {
  note: NoteNode,
  ref: RefNode,
  conceptImage: ConceptImageNode,
  visual3d: Visual3DNode,
  version: VersionNode,
}

// ---- 序列化 ---------------------------------------------------------------

/** 把 React Flow 节点/边收敛回持久化图，剥掉 selected/dragging/measured 等运行时字段。 */
function serialize(nodes: Node[], edges: Edge[]): CanvasGraph {
  return {
    nodes: nodes.map((n) => ({
      id: n.id,
      type: (n.type ?? 'note') as CanvasGraph['nodes'][number]['type'],
      position: n.position,
      data: (n.data ?? {}) as Record<string, unknown>,
    })),
    edges: edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: typeof e.label === 'string' ? e.label : undefined,
    })),
  }
}

/** 从节点取可作生成种子的文字：便签文字 / 参考图标题 / 已有提示词。 */
function seedText(n: Node): string {
  const dd = n.data as { text?: unknown; title?: unknown; prompt?: unknown }
  return (
    (typeof dd.text === 'string' && dd.text) ||
    (typeof dd.title === 'string' && dd.title) ||
    (typeof dd.prompt === 'string' && dd.prompt) ||
    ''
  )
}

// ---- 画布 -----------------------------------------------------------------

type SaveState = 'idle' | 'saving' | 'saved' | 'error'

function Board({
  conceptId,
  conceptTitle,
  conceptStatus,
  initialGraph,
}: {
  conceptId: string
  conceptTitle: string
  conceptStatus: string
  initialGraph: CanvasGraph
}) {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(
    initialGraph.nodes.map((n) => ({ id: n.id, type: n.type, position: n.position, data: n.data })),
  )
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(
    initialGraph.edges.map((e) => ({ id: e.id, source: e.source, target: e.target, label: e.label })),
  )
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiBusy, setAiBusy] = useState(false)
  const [aiMsg, setAiMsg] = useState('')
  const [status, setStatus] = useState(conceptStatus)
  const [commitBusy, setCommitBusy] = useState(false)
  const [selected, setSelected] = useState<Node[]>([])
  const skipFirst = useRef(true)
  const addCount = useRef(0)
  const { screenToFlowPosition } = useReactFlow()

  // 跟踪选区,驱动「框选即生成」上下文栏。
  const onSelectionChange = useCallback(({ nodes: sel }: { nodes: Node[] }) => setSelected(sel), [])
  useOnSelectionChange({ onChange: onSelectionChange })

  const onConnect = useCallback((c: Connection) => setEdges((eds) => addEdge(c, eds)), [setEdges])

  // 从素材选择器加入参考图节点，落在当前视口中央附近并错开，避免叠一起。
  const addRef = useCallback(
    (item: RefItem) => {
      const n = addCount.current++
      const position = screenToFlowPosition({
        x: 380 + (n % 5) * 56,
        y: 170 + (n % 4) * 56,
      })
      const id = `ref_${crypto.randomUUID().slice(0, 8)}`
      setNodes((nds) => [
        ...nds,
        { id, type: 'ref', position, data: { imageUrl: item.imageUrl, title: item.title, sourceId: item.sourceId } },
      ])
    },
    [screenToFlowPosition, setNodes],
  )

  // AI 原生画布核心:一次生成产出 count 张变体并列。确保工作版本 → 记录 baseline →
  // 入队 count 个作业 → 落一排 pending 节点(各认领不同 slot,防抢图),从源节点连边。
  const runImageGeneration = useCallback(
    async (opts: { seed: string; count: number; sources: Node[]; anchor: { x: number; y: number } }) => {
      if (!opts.seed.trim()) {
        setAiMsg('输入提示词，或先选中一个便签/参考图')
        return
      }
      setAiBusy(true)
      setAiMsg('')
      try {
        const wv = await fetch(`/api/concepts/${conceptId}/working-version`, { method: 'POST' })
        const wvJson = (await wv.json()) as { data?: { conceptVersionId?: string } }
        const versionId = wvJson.data?.conceptVersionId
        if (!versionId) throw new Error('工作版本获取失败')

        const baseRes = await fetch(`/api/concept-images?conceptVersionId=${versionId}`)
        const baseJson = (await baseRes.json()) as { data?: { images?: { assetId: string }[] } }
        const baseline = (baseJson.data?.images ?? []).map((im) => im.assetId)

        for (let i = 0; i < opts.count; i += 1) {
          await fetch('/api/concept-images', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ conceptVersionId: versionId, prompt: opts.seed }),
          })
        }

        const fresh = Array.from({ length: opts.count }, (_, i) => ({
          id: `img_${crypto.randomUUID().slice(0, 8)}`,
          type: 'conceptImage' as const,
          position: { x: opts.anchor.x + i * 196, y: opts.anchor.y },
          data: { pending: true, versionId, baseline, slot: i, prompt: opts.seed },
        }))
        setNodes((nds) => [...nds, ...fresh])
        if (opts.sources.length > 0) {
          const src = opts.sources[0]
          setEdges((eds) => [
            ...eds,
            ...fresh.map((n) => ({
              id: `e_${n.id}`,
              source: src.id,
              target: n.id,
              label: opts.count > 1 ? '变体' : '生成',
            })),
          ])
        }
        setAiPrompt('')
        setAiMsg(opts.count > 1 ? `已入队 ${opts.count} 个变体…` : '已入队，生成中…')
      } catch (err) {
        setAiMsg(err instanceof Error ? err.message : '生成失败')
      } finally {
        setAiBusy(false)
      }
    },
    [conceptId, setNodes, setEdges],
  )

  // 底部栏:单张生成。提示词取输入,空则取选中节点。
  const generateImage = useCallback(() => {
    const seedNode = nodes.find((n) => n.selected)
    const seed = aiPrompt.trim() || (seedNode ? seedText(seedNode) : '')
    const anchor = seedNode
      ? { x: seedNode.position.x + 240, y: seedNode.position.y }
      : screenToFlowPosition({ x: 520, y: 280 })
    return runImageGeneration({ seed, count: 1, sources: seedNode ? [seedNode] : [], anchor })
  }, [nodes, aiPrompt, runImageGeneration, screenToFlowPosition])

  // 选区上下文栏:基于选中的一组元素,一次出 3 个变体并列在其下方。
  const generateVariations = useCallback(() => {
    if (selected.length === 0) return
    const seed = aiPrompt.trim() || selected.map(seedText).filter(Boolean).join('，') || `基于选中的 ${selected.length} 个参考`
    const xs = selected.map((n) => n.position.x)
    const ys = selected.map((n) => n.position.y)
    const anchor = { x: (Math.min(...xs) + Math.max(...xs)) / 2 - 196, y: Math.max(...ys) + 260 }
    return runImageGeneration({ seed, count: 3, sources: selected, anchor })
  }, [selected, aiPrompt, runImageGeneration])

  // 图为主体:单张图 hover「出变体」,以该图为源出 3 个变体到其下方。
  const variationsFromNode = useCallback(
    (nodeId: string) => {
      const node = nodes.find((n) => n.id === nodeId)
      if (!node) return
      const seed = seedText(node) || `基于该${node.type === 'ref' ? '参考图' : '概念图'}`
      const anchor = { x: node.position.x - 196, y: node.position.y + 260 }
      runImageGeneration({ seed, count: 3, sources: [node], anchor })
    },
    [nodes, runImageGeneration],
  )

  // 转 3D：同上流程，走 /api/visual-3d，节点认领 baseline 外的新 visual 并轮询到 READY。
  const generate3D = useCallback(async () => {
    const seedNode = nodes.find((n) => n.selected)
    const seed =
      aiPrompt.trim() ||
      (typeof seedNode?.data?.text === 'string' ? seedNode.data.text : '') ||
      (typeof seedNode?.data?.title === 'string' ? seedNode.data.title : '')
    if (!seed.trim()) {
      setAiMsg('输入提示词，或先选中一个便签/参考图')
      return
    }
    setAiBusy(true)
    setAiMsg('')
    try {
      const wv = await fetch(`/api/concepts/${conceptId}/working-version`, { method: 'POST' })
      const wvJson = (await wv.json()) as { data?: { conceptVersionId?: string } }
      const versionId = wvJson.data?.conceptVersionId
      if (!versionId) throw new Error('工作版本获取失败')

      const baseRes = await fetch(`/api/visual-3d?conceptVersionId=${versionId}`)
      const baseJson = (await baseRes.json()) as { data?: { visuals?: { id: string }[] } }
      const baseline = (baseJson.data?.visuals ?? []).map((v) => v.id)

      const enq = await fetch('/api/visual-3d', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conceptVersionId: versionId, prompt: seed }),
      })
      if (!enq.ok) throw new Error('入队失败')

      const nid = `v3d_${crypto.randomUUID().slice(0, 8)}`
      const position = seedNode
        ? { x: seedNode.position.x + 240, y: seedNode.position.y + 200 }
        : screenToFlowPosition({ x: 520, y: 460 })
      setNodes((nds) => [
        ...nds,
        { id: nid, type: 'visual3d', position, data: { pending: true, versionId, baseline, prompt: seed } },
      ])
      if (seedNode) {
        setEdges((eds) => [...eds, { id: `e_${nid}`, source: seedNode.id, target: nid, label: '转3D' }])
      }
      setAiPrompt('')
      setAiMsg('已入队，3D 生成中…')
    } catch (err) {
      setAiMsg(err instanceof Error ? err.message : '生成失败')
    } finally {
      setAiBusy(false)
    }
  }, [nodes, aiPrompt, conceptId, screenToFlowPosition, setNodes, setEdges])

  // 定版：把选中节点(默认全部)快照成一个 ConceptVersion，摘要取选中便签/参考图/提示词，
  // 并在画布上落一个版本节点(选中源连边)，节点内联走概念状态机。
  const commitVersion = useCallback(async () => {
    const chosen = nodes.filter((n) => n.selected)
    const source = chosen.length > 0 ? chosen : nodes
    const parts = source
      .map((n) => {
        const dd = n.data as { text?: unknown; title?: unknown; prompt?: unknown }
        return (
          (typeof dd.text === 'string' && dd.text) ||
          (typeof dd.title === 'string' && dd.title) ||
          (typeof dd.prompt === 'string' && dd.prompt) ||
          ''
        )
      })
      .filter(Boolean)
    const summary = parts.length > 0 ? parts.join('；').slice(0, 200) : `画布定版 · ${nodes.length} 个元素`
    setCommitBusy(true)
    try {
      const res = await fetch(`/api/concepts/${conceptId}/versions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ summary }),
      })
      const json = (await res.json()) as { data?: { versionId?: string; version?: number } }
      if (!res.ok || !json.data?.versionId) throw new Error('定版失败')

      const nid = `ver_${crypto.randomUUID().slice(0, 8)}`
      const position = screenToFlowPosition({ x: 720, y: 440 })
      setNodes((nds) => [...nds, { id: nid, type: 'version', position, data: { version: json.data!.version } }])
      if (chosen.length > 0) {
        setEdges((eds) => [
          ...eds,
          ...chosen.map((s) => ({ id: `ev_${nid}_${s.id}`, source: s.id, target: nid, label: '定版' })),
        ])
      }
    } catch {
      setAiMsg('定版失败')
    } finally {
      setCommitBusy(false)
    }
  }, [nodes, conceptId, screenToFlowPosition, setNodes, setEdges])

  const addNote = useCallback(() => {
    const id = `note_${crypto.randomUUID().slice(0, 8)}`
    setNodes((nds) => [
      ...nds,
      { id, type: 'note', position: { x: 80 + (nds.length % 6) * 40, y: 80 + (nds.length % 6) * 40 }, data: { text: '' } },
    ])
  }, [setNodes])

  // 防抖自动保存：节点/边变化 800ms 后 PUT。首帧（加载）跳过。
  useEffect(() => {
    if (skipFirst.current) {
      skipFirst.current = false
      return
    }
    setSaveState('saving')
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/concepts/${conceptId}/canvas`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ graph: serialize(nodes, edges) }),
        })
        setSaveState(res.ok ? 'saved' : 'error')
      } catch {
        setSaveState('error')
      }
    }, 800)
    return () => clearTimeout(timer)
  }, [nodes, edges, conceptId])

  const saveLabel =
    saveState === 'saving' ? '保存中…' : saveState === 'saved' ? '已保存' : saveState === 'error' ? '保存失败' : ''

  return (
    <CanvasCtx.Provider value={{ conceptId, status, setStatus, onVariations: variationsFromNode }}>
    <div className="flex h-screen flex-col bg-sand">
      {/* slim 顶栏 */}
      <header className="flex items-center gap-3 border-b border-line bg-sand-surface px-4 py-2.5">
        <Link href={`/concepts/${conceptId}`} className="text-[13px] font-semibold text-brand hover:underline">
          ← 返回概念
        </Link>
        <span className="text-sm font-medium text-ink">{conceptTitle}</span>
        <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[11px] text-brand">概念画布</span>
        <button
          type="button"
          onClick={() => setPickerOpen((v) => !v)}
          className={
            'ml-2 rounded-full border px-3 py-1 text-xs font-semibold transition ' +
            (pickerOpen ? 'border-brand bg-brand-soft text-brand' : 'border-line-strong text-ink-dim hover:border-brand hover:text-brand')
          }
        >
          ＋ 素材
        </button>
        <button
          type="button"
          onClick={addNote}
          className="rounded-full border border-brand/40 px-3 py-1 text-xs font-semibold text-brand transition hover:bg-brand-soft"
        >
          ＋ 便签
        </button>
        <button
          type="button"
          onClick={() => void commitVersion()}
          disabled={commitBusy}
          className="rounded-full border border-brand bg-brand px-3 py-1 text-xs font-semibold text-white transition hover:bg-brand-ink disabled:opacity-60"
          title="把选中的一组元素(默认全部)定为一个概念版本，并在画布上推进"
        >
          {commitBusy ? '定版中…' : '📌 定为版本'}
        </button>
        <span className="ml-auto rounded-full bg-amber-50 px-2.5 py-0.5 text-[10.5px] text-amber-700">
          ⚠ 概念图 / 3D 均为视觉概念，不可用于工程与制造
        </span>
        <span className="text-[11px] text-ink-faint">{saveLabel}</span>
      </header>

      <div className="relative min-h-0 flex-1">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          nodeTypes={nodeTypes}
          fitView
          proOptions={{ hideAttribution: true }}
          className="bg-sand"
        >
          <Background gap={20} className="!bg-sand" color="#e7e0d4" />
          <Controls showInteractive={false} />
          <MiniMap pannable zoomable className="!bg-sand-surface" />
        </ReactFlow>
        {nodes.length === 0 ? (
          <div className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center px-4">
            <div className="max-w-md rounded-2xl border border-dashed border-line-strong bg-sand-surface/70 p-6 text-center backdrop-blur-sm">
              <p className="text-sm font-semibold text-ink">AI 概念画布 · 以图发散</p>
              <ul className="mt-3 space-y-1.5 text-left text-xs leading-5 text-ink-dim">
                <li>① 「＋ 素材」拖产品库 / 灵感板参考图，或「＋ 便签」记方向</li>
                <li>② 选中任意图 / 便签 → 顶部「基于选中出 3 个变体」，AI 图并列铺开</li>
                <li>③ 满意的图上 hover「🎨 出变体」继续发散，或「🧊 转 3D」看造型</li>
                <li>④ 选一组「📌 定为版本」→ 一键批准 / 转为开发项目</li>
              </ul>
            </div>
          </div>
        ) : null}
        <MaterialPicker open={pickerOpen} onClose={() => setPickerOpen(false)} onAdd={addRef} />

        {/* 框选即生成:选中一组元素即弹上下文操作栏 */}
        {selected.length > 0 ? (
          <div className="absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-brand/30 bg-sand-surface/95 px-3 py-1.5 shadow-lift backdrop-blur">
            <span className="text-[11px] text-ink-dim">
              已选 <b className="text-ink">{selected.length}</b> 个
            </span>
            <button
              type="button"
              onClick={() => void generateVariations()}
              disabled={aiBusy}
              className="rounded-full bg-brand px-3 py-1 text-xs font-semibold text-white transition hover:bg-brand-ink disabled:opacity-60"
            >
              🎨 基于选中出 3 个变体
            </button>
            <button
              type="button"
              onClick={() => void generate3D()}
              disabled={aiBusy}
              className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-60"
            >
              🧊 转 3D
            </button>
          </div>
        ) : null}

        {/* 底部 AI 生成栏 */}
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center px-4">
          <div className="pointer-events-auto flex max-w-full items-center gap-2 rounded-full border border-line bg-sand-surface/95 px-3 py-2 shadow-lift backdrop-blur">
            <input
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !aiBusy) void generateImage()
              }}
              placeholder="AI 概念图提示词（留空则用选中的便签/参考图）…"
              className="w-64 bg-transparent px-2 text-xs outline-none placeholder:text-ink-faint sm:w-80"
            />
            <button
              type="button"
              onClick={() => void generateImage()}
              disabled={aiBusy}
              className="shrink-0 rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-ink disabled:opacity-60"
            >
              {aiBusy ? '入队中…' : '🎨 生成概念图'}
            </button>
            <button
              type="button"
              onClick={() => void generate3D()}
              disabled={aiBusy}
              className="shrink-0 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-60"
            >
              🧊 转 3D
            </button>
            {aiMsg ? <span className="shrink-0 text-[11px] text-ink-faint">{aiMsg}</span> : null}
          </div>
        </div>
      </div>
    </div>
    </CanvasCtx.Provider>
  )
}

export function CanvasBoard(props: {
  conceptId: string
  conceptTitle: string
  conceptStatus: string
  initialGraph: CanvasGraph
}) {
  return (
    <ReactFlowProvider>
      <Board {...props} />
    </ReactFlowProvider>
  )
}
