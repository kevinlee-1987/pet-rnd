import { z } from 'zod'

// 概念画布的图结构。刻意做成与 React Flow 兼容的 { nodes, edges } 形状，
// 但 data 按节点类型收窄。画布是概念之上的空间「工作层」，节点或引用已有实体
// （ref/conceptImage/visual3d/version），或承载自由内容（note）。

export const CANVAS_NODE_TYPES = ['note', 'ref', 'conceptImage', 'visual3d', 'version'] as const
export type CanvasNodeType = (typeof CANVAS_NODE_TYPES)[number]

// 单画布的规模上限，兼作滥用/超大 payload 的护栏。
export const MAX_CANVAS_NODES = 400
export const MAX_CANVAS_EDGES = 800

const positionSchema = z.object({ x: z.number().finite(), y: z.number().finite() })

// data 存成松散 JSON：不同节点类型字段不同，前端各自解释。这里只做尺寸/类型护栏，
// 不强绑每种 data 形状，避免前端迭代频繁改 schema。
const nodeSchema = z.object({
  id: z.string().min(1).max(200),
  type: z.enum(CANVAS_NODE_TYPES),
  position: positionSchema,
  data: z.record(z.string(), z.unknown()).default({}),
  width: z.number().finite().optional(),
  height: z.number().finite().optional(),
})

const edgeSchema = z.object({
  id: z.string().min(1).max(200),
  source: z.string().min(1).max(200),
  target: z.string().min(1).max(200),
  sourceHandle: z.string().max(200).nullish(),
  targetHandle: z.string().max(200).nullish(),
  label: z.string().max(120).optional(),
})

export const canvasGraphSchema = z.object({
  nodes: z.array(nodeSchema).max(MAX_CANVAS_NODES),
  edges: z.array(edgeSchema).max(MAX_CANVAS_EDGES),
})

export type CanvasNode = z.infer<typeof nodeSchema>
export type CanvasEdge = z.infer<typeof edgeSchema>
export type CanvasGraph = z.infer<typeof canvasGraphSchema>

export const EMPTY_CANVAS: CanvasGraph = { nodes: [], edges: [] }

/** 宽松解析：库里可能存着旧/半成品图，坏数据回退到空画布而非抛错。 */
export function parseCanvasGraph(raw: unknown): CanvasGraph {
  const result = canvasGraphSchema.safeParse(raw)
  return result.success ? result.data : EMPTY_CANVAS
}
