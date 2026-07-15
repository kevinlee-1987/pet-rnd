import { NextResponse } from 'next/server'

export interface ApiOk<TData extends object> {
  ok: true
  data: TData
}

export interface ApiError {
  ok: false
  error: {
    code: string
    message: string
  }
}

export function ok<TData extends object>(
  data: TData,
  init?: ResponseInit,
): NextResponse<ApiOk<TData>> {
  return NextResponse.json({ ok: true, data }, init)
}

export function fail(code: string, message: string, status = 500): NextResponse<ApiError> {
  return NextResponse.json({
    ok: false,
    error: { code, message },
  }, { status })
}
