const ICONS: Record<string, string> = {
  宠物窝: 'M8 40c0-6 5-10 12-10h24c7 0 12 4 12 10v6H8z M12 30c0-6 4-10 10-10h20c6 0 10 4 10 10',
  出行携带: 'M12 22h40v28H12z M24 22c0-6 3-10 8-10s8 4 8 10',
  喂养器具: 'M14 32h36l-4 12a6 6 0 0 1-6 4H24a6 6 0 0 1-6-4z M22 32c0-6 4-10 10-10s10 4 10 10',
  猫爬架: 'M30 50V20 M18 10h24v12H18z M20 34h20v10H20z',
  玩具磨爪: 'M32 16v32 M16 32h32 M22 22l20 20 M42 22 22 42',
}

function iconFor(category: string | null): string {
  return (category && ICONS[category]) || 'M16 24h32v20a4 4 0 0 1-4 4H20a4 4 0 0 1-4-4z M20 24c0-7 5-12 12-12s12 5 12 12'
}

function gradient(palette: string[]): string {
  if (palette.length >= 2) return `linear-gradient(145deg, ${palette[0]}, ${palette[palette.length - 1]})`
  return 'linear-gradient(145deg, #e8e3d8, #8a9a8f)'
}

export function ProductThumb({
  palette,
  category,
  height,
}: {
  palette: string[]
  category: string | null
  height: number
}) {
  return (
    <div
      className="grid place-items-center"
      style={{ height, background: gradient(palette) }}
    >
      <svg viewBox="0 0 64 64" fill="none" stroke="rgba(28,32,29,0.55)" strokeWidth="3" strokeLinejoin="round" className="h-[42%] w-[42%]">
        <path d={iconFor(category)} />
      </svg>
    </div>
  )
}

/** 稳定的卡片高度(按 id 散列),形成瀑布流参差。 */
export function stableHeight(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return 220 + (h % 5) * 24
}
