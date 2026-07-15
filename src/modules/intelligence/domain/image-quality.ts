/**
 * 产品图质量过滤:挡掉 logo / 图标 / 徽标 / 占位图 / 支付社媒图标 / 明显小尺寸缩略图。
 * 用于所有入库路径(Shopify/Woo/产品页适配器 + 扩展回传),避免低质量图当产品缩略图。
 *
 * 分层:
 *  ① 结构性垃圾(logo/icon/占位/雪碧图…)——真实产品文件名几乎不会含,按路径匹配。
 *  ② 社媒/支付/徽标名(instagram/visa/badge…)——品牌常塞进长文件名做 SEO,
 *     只在"短文件名"(真图标/徽标才这么短)时才判,避免误杀关键词堆砌的真产品图。
 */

// ① 结构性垃圾词:命中即低质。只匹配**文件名**(不匹配目录),避免站点目录名(如 /swatch/、
//    含 icon 的路径段)误杀真产品图。真实产品文件名几乎不会含这些词。
//    注:不含 "1x1"(撞 USA1x1)、"icon"(撞 "Charcoal Icon" 花色名)、
//    "loading"(撞 "top-loading" 顶开式卖点)——这些通用词会出现在真产品名里。
const STRUCT_RE =
  /(\blogo|favicon|sprite|placeholder|\bspacer\b|\bblank\b|no[_-]?image|noimage|coming[_-]?soon|swatch|watermark|\bpixel\b)/i

// ② 社媒/支付/徽标名:仅在短文件名下才判(见 SHORT_NAME_MAX),
//    避免品牌把 instagram 之类词塞进长文件名做 SEO 时误杀。
const SOCIAL_PAY_RE =
  /(instagram|facebook|pinterest|twitter|tiktok|youtube|whatsapp|\bsocial\b|payment|visa|mastercard|paypal|\bamex\b|\bbadge\b|\bavatar\b|\bbanner\b|\bflags?\b)/i
const SHORT_NAME_MAX = 40

// 明显小尺寸:只认 CDN 参数 width/height ≤ 99(1~2 位数)。
// 不认文件名里的 WxH——窝垫/箱包/围栏常把**产品尺寸**(如 45x45)写进文件名,会误杀。
const TINY_SIZE_RE = /[?&](?:width|w|height|h|size)=\d{1,2}(?:&|$)/i

function pathAndName(url: string): { path: string; name: string } {
  try {
    const p = new URL(url).pathname
    return { path: p, name: p.split('/').pop() || p }
  } catch {
    return { path: url, name: url }
  }
}

/** true = 该图判为低质量,应过滤。 */
export function isLowQualityImageUrl(url: unknown): boolean {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return true
  if (/\.svg(\?|#|$)/i.test(url)) return true // SVG 多为图标/logo
  const { name } = pathAndName(url)
  if (STRUCT_RE.test(name)) return true
  if (name.length <= SHORT_NAME_MAX && SOCIAL_PAY_RE.test(name)) return true
  if (TINY_SIZE_RE.test(url)) return true
  return false
}

/** 过滤图数组,去掉低质量图,保留顺序、去重。 */
export function filterImageUrls(urls: readonly (string | null | undefined)[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const u of urls) {
    if (typeof u !== 'string' || !u) continue
    if (isLowQualityImageUrl(u)) continue
    if (seen.has(u)) continue
    seen.add(u)
    out.push(u)
  }
  return out
}
