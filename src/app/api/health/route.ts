import packageJson from '../../../../package.json'
import { ok } from '../_shared/json'

export const dynamic = 'force-dynamic'

export function GET() {
  return ok({
    app: packageJson.name,
    version: packageJson.version,
    time: new Date().toISOString(),
  })
}
