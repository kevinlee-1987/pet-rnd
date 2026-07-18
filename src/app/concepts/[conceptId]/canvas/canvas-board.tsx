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

const nodeTypes = { note: NoteNode, ref: RefNode }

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
