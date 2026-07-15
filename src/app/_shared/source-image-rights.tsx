/**
 * 来源图片权利状态 UI。
 * 抓取自外部品牌站的产品图一律为「仅参考」（REFERENCE_ONLY）：非企业自有、未获授权，
 * 只能作研发灵感参考，不可直接用于生产、对外宣传或商用。与灵感/概念图的权利标注一致。
 */

export const SOURCE_IMAGE_RIGHTS = 'REFERENCE_ONLY' as const

export function SourceRightsBadge({ className = '' }: { className?: string }) {
  return (
    <span
      title="抓取自外部来源，仅供研发参考，未获授权，不可用于生产/对外"
      className={
        'inline-flex items-center gap-1 rounded-full bg-sand-surface/85 px-2 py-0.5 text-[10px] font-medium text-amber-700 backdrop-blur ' +
        className
      }
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3 w-3">
        <path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
      </svg>
      {SOURCE_IMAGE_RIGHTS}
    </span>
  )
}

export function SourceRightsNotice({ brandName }: { brandName?: string | null }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12.5px] text-amber-800">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mt-0.5 h-4 w-4 shrink-0">
        <path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
      </svg>
      <p className="m-0 leading-5">
        来源图片权利状态：<span className="font-mono font-semibold">{SOURCE_IMAGE_RIGHTS}</span>。
        {brandName ? `抓取自 ${brandName}，` : '抓取自外部来源，'}
        为外部素材、非企业自有，仅供研发灵感参考，<span className="font-semibold">不可直接用于生产、对外或商用</span>。
      </p>
    </div>
  )
}
