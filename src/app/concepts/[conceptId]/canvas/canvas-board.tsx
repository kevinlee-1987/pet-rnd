'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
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

/** 参考图：引用产品库/灵感板的图（Phase 2 拖入）。 */
function RefNode({ data, selected }: NodeProps) {
  const d = data as { imageUrl?: string; title?: string }
  return (
    <div
      className={
        'w-44 overflow-hidden rounded-xl border bg-sand-surface shadow-card transition ' +
        (selected ? 'border-brand ring-2 ring-brand/30' : 'border-line')
      }
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-line-strong !bg-sand-chip" />
      {d.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={d.imageUrl} alt={d.title ?? '参考图'} className="block aspect-square w-full object-cover" />
      ) : (
        <div className="grid aspect-square w-full place-items-center bg-sand-s2 text-[11px] text-ink-faint">参考图</div>
      )}
      {d.title ? <p className="truncate px-2 py-1.5 text-[11px] text-ink-dim">{d.title}</p> : null}
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-line-strong !bg-sand-chip" />
    </div>
  )
}

/** AI 概念图节点：pending 时轮询该版本的概念图，出现 baseline 之外的新图即落定。
 *  概念图行只在 worker 生成完成时写入，故「新 assetId」即本次就绪结果。 */
function ConceptImageNode({ id, data, selected }: NodeProps) {
  const { updateNodeData } = useReactFlow()
  const d = data as {
    imageUrl?: string
    assetId?: string
    pending?: boolean
    failed?: boolean
    versionId?: string
    baseline?: string[]
    prompt?: string
  }
  const isHttp = typeof d.imageUrl === 'string' && /^https?:\/\//.test(d.imageUrl)

  useEffect(() => {
    if (!d.pending || !d.versionId) return
    const baseline = new Set(d.baseline ?? [])
    let tries = 0
    let done = false
    const timer = setInterval(async () => {
      tries += 1
      try {
        const res = await fetch(`/api/concept-images?conceptVersionId=${d.versionId}`)
        const json = (await res.json()) as { data?: { images?: { assetId: string; storageKey: string | null }[] } }
        const fresh = (json.data?.images ?? []).find((im) => !baseline.has(im.assetId))
        if (fresh) {
          done = true
          clearInterval(timer)
          updateNodeData(id, { ...d, pending: false, imageUrl: fresh.storageKey ?? undefined, assetId: fresh.assetId })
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
        'w-44 overflow-hidden rounded-xl border bg-sand-surface shadow-card transition ' +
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
      <p className="truncate px-2 py-1.5 text-[10px] text-ink-dim">{d.prompt ? `🎨 ${d.prompt}` : 'AI 概念图'}</p>
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-brand/40 !bg-brand-soft" />
    </div>
  )
}

const nodeTypes = { note: NoteNode, ref: RefNode, conceptImage: ConceptImageNode }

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

// ---- 画布 -----------------------------------------------------------------

type SaveState = 'idle' | 'saving' | 'saved' | 'error'

function Board({
  conceptId,
  conceptTitle,
  initialGraph,
}: {
  conceptId: string
  conceptTitle: string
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
  const skipFirst = useRef(true)
  const addCount = useRef(0)
  const { screenToFlowPosition } = useReactFlow()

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

  // 画布上跑 AI 概念图:提示词取输入,空则取选中的便签文字/参考图标题。
  // 流程:确保工作版本 → 记录当前图 assetId 作 baseline → 入队 → 加 pending 节点(选中源则连边)。
  const generateImage = useCallback(async () => {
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

      const baseRes = await fetch(`/api/concept-images?conceptVersionId=${versionId}`)
      const baseJson = (await baseRes.json()) as { data?: { images?: { assetId: string }[] } }
      const baseline = (baseJson.data?.images ?? []).map((im) => im.assetId)

      const enq = await fetch('/api/concept-images', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conceptVersionId: versionId, prompt: seed }),
      })
      if (!enq.ok) throw new Error('入队失败')

      const nid = `img_${crypto.randomUUID().slice(0, 8)}`
      const position = seedNode
        ? { x: seedNode.position.x + 240, y: seedNode.position.y }
        : screenToFlowPosition({ x: 520, y: 280 })
      setNodes((nds) => [
        ...nds,
        { id: nid, type: 'conceptImage', position, data: { pending: true, versionId, baseline, prompt: seed } },
      ])
      if (seedNode) {
        setEdges((eds) => [...eds, { id: `e_${nid}`, source: seedNode.id, target: nid, label: '生成' }])
      }
      setAiPrompt('')
      setAiMsg('已入队，生成中…')
    } catch (err) {
      setAiMsg(err instanceof Error ? err.message : '生成失败')
    } finally {
      setAiBusy(false)
    }
  }, [nodes, aiPrompt, conceptId, screenToFlowPosition, setNodes, setEdges])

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
        <span className="ml-auto text-[11px] text-ink-faint">{saveLabel}</span>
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
        <MaterialPicker open={pickerOpen} onClose={() => setPickerOpen(false)} onAdd={addRef} />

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
            {aiMsg ? <span className="shrink-0 text-[11px] text-ink-faint">{aiMsg}</span> : null}
          </div>
        </div>
      </div>
    </div>
  )
}

export function CanvasBoard(props: { conceptId: string; conceptTitle: string; initialGraph: CanvasGraph }) {
  return (
    <ReactFlowProvider>
      <Board {...props} />
    </ReactFlowProvider>
  )
}
