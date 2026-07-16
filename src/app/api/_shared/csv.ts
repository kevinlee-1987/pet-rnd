import { NextResponse } from 'next/server'

/** CSV 字段转义:含逗号/引号/换行的用双引号包裹并转义内部引号。 */
function escapeCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value)
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export interface CsvColumn<T> {
  header: string
  value: (row: T) => unknown
}

/** 生成 CSV 文本(含表头)。前置 UTF-8 BOM,保证 Excel 正确识别中文。 */
export function toCsv<T>(rows: readonly T[], columns: ReadonlyArray<CsvColumn<T>>): string {
  const head = columns.map((c) => escapeCell(c.header)).join(',')
  const body = rows.map((r) => columns.map((c) => escapeCell(c.value(r))).join(',')).join('\n')
  return `﻿${head}\n${body}\n`
}

/** 以附件形式下载 CSV。 */
export function csvResponse(filename: string, csv: string): NextResponse {
  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  })
}
