import { readR2Config } from './r2-config'
import { R2ObjectStorage } from './r2-object-storage'

export function createObjectStorage(): R2ObjectStorage {
  return new R2ObjectStorage(readR2Config())
}
