import Link from 'next/link'

/**
 * 未登录/无权限时的页面占位。开发环境默认启用 dev fallback，通常不会看到；
 * 生产或关闭 fallback（AUTH_ALLOW_DEV_FALLBACK=false）后无有效会话即渲染此页。
 */
export function SignInNotice() {
  return (
    <main className="flex min-h-screen flex-col items-start justify-center bg-sand px-6 py-12 font-sans text-ink">
      <div className="mx-auto w-full max-w-2xl">
        <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-brand">Authentication required</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">需要登录</h1>
        <p className="mt-4 max-w-xl text-sm leading-6 text-ink-dim">
          当前请求没有有效会话,或你的账号不属于任何租户。请先登录后再访问业务数据。
          租户归属由服务端会话决定,不能通过 URL 或客户端参数指定。
        </p>
        <Link href="/discover" className="mt-8 inline-block rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-ink">
          进入工作台
        </Link>
      </div>
    </main>
  )
}
