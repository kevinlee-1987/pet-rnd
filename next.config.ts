import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Next 16 默认屏蔽 dev 资源(含 HMR WebSocket)的跨源请求。localhost 与 127.0.0.1 被视为不同源,
  // 会导致 HMR 握手失败 → Turbopack 运行时起不来 → 整页不 hydrate、按钮全失效。允许本地两种 host。
  allowedDevOrigins: ['localhost', '127.0.0.1'],
}

export default nextConfig

