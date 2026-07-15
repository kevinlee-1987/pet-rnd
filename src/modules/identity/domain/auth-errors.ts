/**
 * 鉴权与授权错误。放在 identity 域内，只携带一个 status 数字和 code，
 * 不依赖 Next.js / HTTP 框架，便于 application 层抛出、interface 层翻译。
 */

export class UnauthorizedError extends Error {
  readonly status = 401
  readonly code = 'UNAUTHORIZED'
  constructor(message = '未认证') {
    super(message)
    this.name = 'UnauthorizedError'
  }
}

export class ForbiddenError extends Error {
  readonly status = 403
  readonly code = 'FORBIDDEN'
  constructor(message = '无权限') {
    super(message)
    this.name = 'ForbiddenError'
  }
}

export type AuthError = UnauthorizedError | ForbiddenError

export function isAuthError(error: unknown): error is AuthError {
  return error instanceof UnauthorizedError || error instanceof ForbiddenError
}
