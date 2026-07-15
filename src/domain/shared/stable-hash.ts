import { createHash } from 'node:crypto'

type JsonLike = null | boolean | number | string | readonly JsonLike[] | { readonly [key: string]: JsonLike }

function normalize(value: unknown): JsonLike {
  if (value === null) return null
  if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') return value
  if (Array.isArray(value)) return value.map((item) => normalize(item))
  if (typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, item]) => item !== undefined)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, normalize(item)]),
    )
  }
  return String(value)
}

export function stableHash(value: unknown): string {
  const normalized = JSON.stringify(normalize(value))
  return createHash('sha256').update(normalized).digest('hex')
}
