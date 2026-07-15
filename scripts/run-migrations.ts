import { spawnSync } from 'node:child_process'
import { loadDotEnv } from '../src/infrastructure/env/load-dotenv'

loadDotEnv()

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL 未配置，无法执行数据库迁移')
}

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx'
const result = spawnSync(npx, ['prisma', 'migrate', 'deploy'], {
  stdio: 'inherit',
  env: process.env,
  shell: process.platform === 'win32',
})

if (result.error) throw result.error
if (result.status !== 0) {
  throw new Error(`数据库迁移失败，退出码：${result.status ?? 'unknown'}`)
}
