/**
 * 开发守护进程:拉起并看护 dev server + worker。
 *   - 子进程退出 → 自动重启(指数退避)
 *   - dev server 健康检查(/api/health)连续失败 → 杀掉重启(Windows 按进程树 /T /F)
 * 用法:  npm run dev:guard          (默认端口 3417,或用 PET_RND_PORT 覆盖)
 * 退出:  Ctrl+C 一次,守护会先停所有子进程再退出。
 */
import { spawn } from 'node:child_process'

const PORT = process.env.PET_RND_PORT || '3417'
const HEALTH_URL = `http://127.0.0.1:${PORT}/api/health`
const HEALTH_INTERVAL_MS = 15_000
const HEALTH_FAILS_BEFORE_RESTART = 3
const HEALTH_GRACE_MS = 30_000 // 启动后给足编译时间再开始健康检查
const isWin = process.platform === 'win32'

function ts() {
  return new Date().toISOString().slice(11, 19)
}
function log(name, msg) {
  process.stdout.write(`[${ts()}] [guard:${name}] ${msg}\n`)
}

/** 结束一个子进程(含其子孙)。Windows 用 taskkill /T /F 杀进程树。 */
function killTree(child) {
  if (!child || child.killed || child.exitCode !== null) return
  if (isWin && child.pid) {
    try {
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
    } catch {
      child.kill('SIGKILL')
    }
  } else {
    child.kill('SIGTERM')
  }
}

class Service {
  constructor({ name, command, args, health }) {
    this.name = name
    this.command = command
    this.args = args
    this.health = health
    this.child = null
    this.restarts = 0
    this.healthFails = 0
    this.startedAt = 0
    this.stopping = false
    this.timer = null
  }

  start() {
    this.startedAt = Date.now()
    this.healthFails = 0
    log(this.name, `启动:${this.command} ${this.args.join(' ')}`)
    // shell:true 让 Windows 也能解析 npx;继承 stdio 便于看子进程日志。
    this.child = spawn(this.command, this.args, { stdio: 'inherit', shell: true, env: process.env })

    this.child.on('exit', (code, signal) => {
      if (this.stopping) return
      const alive = Date.now() - this.startedAt
      log(this.name, `退出(code=${code} signal=${signal}),存活 ${Math.round(alive / 1000)}s,准备重启`)
      this.scheduleRestart(alive)
    })
    this.child.on('error', (err) => {
      log(this.name, `spawn 错误:${err.message}`)
    })
  }

  scheduleRestart(aliveMs) {
    // 存活够久(>60s)视为正常运行后崩溃,立即重启;否则退避,避免崩溃循环刷屏。
    if (aliveMs > 60_000) this.restarts = 0
    else this.restarts += 1
    const backoff = Math.min(1000 * 2 ** this.restarts, 30_000)
    setTimeout(() => { if (!this.stopping) this.start() }, backoff)
  }

  async checkHealth() {
    if (!this.health || this.stopping) return
    if (Date.now() - this.startedAt < HEALTH_GRACE_MS) return // 启动宽限期
    try {
      const ctrl = new AbortController()
      const t = setTimeout(() => ctrl.abort(), 5000)
      const res = await fetch(this.health, { signal: ctrl.signal })
      clearTimeout(t)
      if (res.ok) {
        if (this.healthFails > 0) log(this.name, '健康恢复')
        this.healthFails = 0
        return
      }
      throw new Error(`HTTP ${res.status}`)
    } catch (e) {
      this.healthFails += 1
      log(this.name, `健康检查失败(${this.healthFails}/${HEALTH_FAILS_BEFORE_RESTART}):${e.message}`)
      if (this.healthFails >= HEALTH_FAILS_BEFORE_RESTART) {
        log(this.name, '连续失败,杀掉重启')
        this.healthFails = 0
        killTree(this.child) // 触发 exit → scheduleRestart
      }
    }
  }

  beginHealthLoop() {
    if (!this.health) return
    this.timer = setInterval(() => void this.checkHealth(), HEALTH_INTERVAL_MS)
  }

  stop() {
    this.stopping = true
    if (this.timer) clearInterval(this.timer)
    killTree(this.child)
  }
}

const services = [
  { name: 'dev', command: 'npx', args: ['next', 'dev', '-p', PORT], health: HEALTH_URL },
  { name: 'worker', command: 'npx', args: ['tsx', 'src/workers/index.ts'], health: null },
].map((s) => new Service(s))

log('main', `看护 dev(:${PORT}) + worker;健康检查每 ${HEALTH_INTERVAL_MS / 1000}s,连续 ${HEALTH_FAILS_BEFORE_RESTART} 次失败即重启`)
for (const s of services) {
  s.start()
  s.beginHealthLoop()
}

let shuttingDown = false
function shutdown() {
  if (shuttingDown) return
  shuttingDown = true
  log('main', '收到退出信号,停止所有子进程…')
  for (const s of services) s.stop()
  setTimeout(() => process.exit(0), 1500)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
