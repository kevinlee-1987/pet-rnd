/**
 * 维度归一映射。本地视觉模型解析出的 material/style/audience 是自由文本、非常发散
 * (材质 196 / 人群 106 / 风格 89 个 distinct 值),用关键词规则收敛到少量标准桶,
 * 让左侧筛选整洁、可用。规则按顺序匹配,先具体后一般;命中即停。
 */

type Rule = [RegExp, string]

function applyRules(rules: readonly Rule[], fallback: string, raw: string | null): string | null {
  if (raw === null || raw === undefined) return raw
  const v = String(raw).trim()
  if (!v) return null
  for (const [re, canonical] of rules) {
    if (re.test(v)) return canonical
  }
  return fallback
}

// ---- 材质 ----
const MATERIAL_RULES: readonly Rule[] = [
  [/皮革|真皮|头层皮|pu\s?皮|牛皮|羊皮/i, '皮革'],
  [/不锈钢|金属|铝合金|铝|铁|钢|铜/i, '金属'],
  [/陶瓷|瓷|玻璃/i, '陶瓷玻璃'],
  [/实木|木质|竹|藤/i, '木竹'],
  [/羊羔绒|摇粒绒|毛绒|法兰绒|绒|针织|毛线/i, '绒毛针织'],
  [/塑料|abs|pvc|tpu|tpr|epp|橡胶|硅胶|树脂|聚丙烯|\bpp\b|聚乙烯|\bpe\b/i, '塑料橡胶'],
  [/尼龙|nylon/i, '尼龙'],
  [/涤纶|聚酯|牛津|oxford|ecoweave|织带|化纤|合成纤维|涤/i, '涤纶牛津'],
  [/帆布|棉|亚麻|麻布|麻|织物|织带|纺织|布料|布|织/i, '棉麻帆布'],
  [/纸板|卡纸|纸/i, '纸'],
]

// ---- 风格 ----
const STYLE_RULES: readonly Rule[] = [
  [/奶油|ins|cream/i, '奶油风'],
  [/极简|简约|简洁|minimal/i, '简约'],
  [/户外|机能|运动|sport/i, '户外运动'],
  [/原木|日式|和风|自然|侘寂|wabi|清新/i, '自然原木'],
  [/可爱|卡通|萌|cute|cartoon/i, '可爱卡通'],
  [/复古|vintage|经典|classic|时尚|潮流|ins?风/i, '经典时尚'],
  [/轻奢|奢华|高端|高级|luxur/i, '轻奢'],
  [/科技|现代|工业|modern|tech/i, '现代科技'],
  [/环保|eco|环境|可持续/i, '环保'],
  [/休闲|实用|专业|简单|casual/i, '休闲实用'],
]

// ---- 目标人群 ----
const AUDIENCE_RULES: readonly Rule[] = [
  [/水族|鱼|观赏鱼|龟/i, '水族爱好者'],
  [/猫/i, '养猫人群'],
  [/狗|犬/i, '养狗人群'],
  [/儿童|婴儿|小孩|kid|child/i, '儿童家庭'],
  [/精致|品质|讲究/i, '精致养宠'],
  [/高端|高级|奢/i, '高端人群'],
  [/都市|青年|年轻|白领|young/i, '都市青年'],
  [/多宠|家庭|family/i, '多宠家庭'],
  [/户外/i, '户外人群'],
]

export function canonicalMaterial(raw: string | null): string | null {
  return applyRules(MATERIAL_RULES, '其他', raw)
}
export function canonicalStyle(raw: string | null): string | null {
  return applyRules(STYLE_RULES, '其他', raw)
}
export function canonicalAudience(raw: string | null): string | null {
  return applyRules(AUDIENCE_RULES, '通用', raw)
}

/** 对一条解析结果的可归一维度做归一(material/style/audience);category/priceTier 已足够整洁,保持不变。 */
export function normalizeFacets<T extends { material?: string | null; style?: string | null; audience?: string | null }>(
  input: T,
): T {
  return {
    ...input,
    material: canonicalMaterial(input.material ?? null),
    style: canonicalStyle(input.style ?? null),
    audience: canonicalAudience(input.audience ?? null),
  }
}
