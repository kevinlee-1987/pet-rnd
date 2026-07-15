/**
 * 页内抓取(注入到目标站页面执行,使用用户真实会话 → 绕过 Cloudflare/bot 封锁)。
 * 策略优先级:Shopify products.json → WooCommerce Store API → 当前页 JSON-LD/OG。
 * 返回 { platform, brand:{domain,name}, products:[...] }。为可序列化,函数自包含、无外部闭包。
 */
async function petrndExtract(maxPages, pageOnly) {
  const domain = location.hostname.replace(/^www\./, '');
  const origin = location.origin;
  const out = [];
  const strip = (h) => (h || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/\s+/g, ' ').trim().slice(0, 1200);
  const brandName = () =>
    (document.querySelector('meta[property="og:site_name"]') || {}).content ||
    document.title.split(/[|\-–—]/)[0].trim() ||
    domain;

  // ---- 1) Shopify /products.json ----
  if (!pageOnly) try {
    for (let page = 1; page <= (maxPages || 10); page++) {
      const r = await fetch(`${origin}/products.json?limit=250&page=${page}`, { credentials: 'include' });
      if (!r.ok) break;
      const data = await r.json();
      const list = (data && data.products) || [];
      if (!list.length) break;
      for (const p of list) {
        if (!p.handle || !p.title) continue;
        const v = (p.variants || []).find((x) => x.price);
        out.push({
          externalId: String(p.id),
          url: `${origin}/products/${p.handle}`,
          title: p.title,
          description: strip(p.body_html),
          price: v ? String(v.price) : undefined,
          currency: (window.Shopify && window.Shopify.currency && window.Shopify.currency.active) || 'USD',
          imageUrls: (Array.isArray(p.images) ? p.images : []).map((i) => i && i.src).filter(Boolean),
        });
      }
      if (list.length < 250) break;
    }
    if (out.length) return { platform: 'shopify', brand: { domain, name: brandName() }, products: out };
  } catch (e) { /* fall through */ }

  // ---- 2) WooCommerce Store API ----
  if (!pageOnly) try {
    for (let page = 1; page <= (maxPages || 10); page++) {
      const r = await fetch(`${origin}/wp-json/wc/store/v1/products?per_page=100&page=${page}`, { credentials: 'include' });
      if (!r.ok) break;
      const list = await r.json();
      if (!Array.isArray(list) || !list.length) break;
      for (const p of list) {
        if (!p.id || !p.name) continue;
        let price, currency;
        if (p.prices && p.prices.price) {
          const minor = typeof p.prices.currency_minor_unit === 'number' ? p.prices.currency_minor_unit : 2;
          price = (Number(p.prices.price) / Math.pow(10, minor)).toFixed(minor);
          currency = p.prices.currency_code || 'USD';
        }
        out.push({
          externalId: String(p.id),
          url: p.permalink || `${origin}/?p=${p.id}`,
          title: strip(p.name),
          description: strip(p.short_description || p.description),
          price, currency,
          imageUrls: (Array.isArray(p.images) ? p.images : []).map((i) => i && i.src).filter(Boolean),
        });
      }
      if (list.length < 100) break;
    }
    if (out.length) return { platform: 'woocommerce', brand: { domain, name: brandName() }, products: out };
  } catch (e) { /* fall through */ }

  // ---- 3) 当前页 JSON-LD Product(单品/当前页) + OG 兜底 ----
  try {
    const found = [];
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) return node.forEach(walk);
      const type = node['@type'];
      const isProduct = type === 'Product' || (Array.isArray(type) && type.includes('Product'));
      if (isProduct && node.name) found.push(node);
      if (node['@graph']) walk(node['@graph']);
    };
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      try { walk(JSON.parse(s.textContent)); } catch (e) { /* skip */ }
    }
    const og = (p) => { const m = document.querySelector(`meta[property="${p}"]`); return m ? m.content : undefined; };
    if (found.length) {
      for (const p of found) {
        const offer = Array.isArray(p.offers) ? p.offers[0] : p.offers;
        const imgs = Array.isArray(p.image) ? p.image : p.image ? [p.image] : (og('og:image') ? [og('og:image')] : []);
        out.push({
          externalId: String(p.sku || p.productID || location.pathname),
          url: location.href.split('?')[0],
          title: p.name,
          description: strip(p.description) || og('og:description'),
          price: offer && offer.price != null ? String(offer.price) : undefined,
          currency: offer && offer.priceCurrency ? offer.priceCurrency : undefined,
          imageUrls: imgs.filter(Boolean),
        });
      }
      return { platform: 'json-ld', brand: { domain, name: brandName() }, products: out };
    }
    // 纯 OG 兜底(当前页当作一个产品)
    const ogTitle = og('og:title');
    if (ogTitle && og('og:type') === 'product') {
      out.push({
        externalId: location.pathname,
        url: location.href.split('?')[0],
        title: ogTitle,
        description: og('og:description'),
        price: og('product:price:amount') || og('og:price:amount'),
        currency: og('product:price:currency') || og('og:price:currency'),
        imageUrls: og('og:image') ? [og('og:image')] : [],
      });
      return { platform: 'og', brand: { domain, name: brandName() }, products: out };
    }
  } catch (e) { /* fall through */ }

  // ---- 4) DOM 列表启发式(自建站/Cafe24/日站等无结构化数据的列表页)----
  try {
    const abs = (u) => { try { return new URL(u, location.href).href.split('#')[0]; } catch (e) { return null; } };
    const sameSite = (u) => { try { return new URL(u).hostname.replace(/^www\./, '') === domain; } catch (e) { return false; } };
    const bestImg = (card) => {
      const img = card.querySelector('img');
      if (img) {
        const ss = (img.getAttribute('srcset') || '').split(',')[0].trim().split(' ')[0];
        const cand = img.getAttribute('data-src') || img.getAttribute('data-original') || img.getAttribute('data-lazy') ||
          img.getAttribute('data-echo') || ss || img.currentSrc || img.getAttribute('src');
        if (cand && !/^data:|blank|placeholder|spacer|1x1|no[_-]?image|loading\.gif/i.test(cand)) return abs(cand);
      }
      for (const n of card.querySelectorAll('*')) {
        const bg = getComputedStyle(n).backgroundImage;
        if (bg && bg.includes('url(')) { const m = bg.match(/url\(["']?([^"')]+)/); if (m && !/^data:/.test(m[1])) return abs(m[1]); }
      }
      return null;
    };
    // 解析价格为 {amount, currency}:支持货币码/符号前缀(KRW 38,000 / $12.00 / ₩38,000)及后缀(38,000원 / 1600円)。
    const CUR = { '₩': 'KRW', '원': 'KRW', krw: 'KRW', '$': 'USD', usd: 'USD', cad: 'CAD', '¥': 'JPY', '円': 'JPY', jpy: 'JPY', '€': 'EUR', eur: 'EUR', '£': 'GBP', gbp: 'GBP', '元': 'CNY', cny: 'CNY' };
    const parsePrice = (text) => {
      const m = (text || '').match(/(?:krw|usd|cad|jpy|eur|gbp|cny|₩|\$|¥|€|£)\s?[\d,]+(?:\.\d{1,2})?|[\d,]+(?:\.\d{1,2})?\s?(?:원|円|元)/i);
      if (!m) return {};
      const amount = m[0].replace(/[^\d.]/g, '');
      const cm = m[0].match(/krw|usd|cad|jpy|eur|gbp|cny|₩|\$|¥|€|£|원|円|元/i);
      const currency = cm ? (CUR[cm[0].toLowerCase()] || CUR[cm[0]]) : undefined;
      return amount ? { amount, currency } : {};
    };
    // 命中产品详情链接;但排除 分类/看板/列表/账户等非产品页(路径开头判断,避免误杀含 /category/ 段的详情 URL)。
    const linkRe = /\/(products?|item|goods|dp)\b|product[_-]?(no|id|code|seq)=|goods[_-]?(no|code|seq)=|\/goods_view|\/products\/detail|\/product\/detail/i;
    const startExcl = /^\/(category|categories|board|search|mypage|login|logout|cart|order|review|qna|notice|about|contact|faq|guide|policy|terms|event|intro|lookbook|main|index)\b/i;
    const seen = new Set();
    const items = [];
    for (const a of document.querySelectorAll('a[href]')) {
      const href = a.getAttribute('href') || '';
      if (!href || /^(#|javascript:|mailto:|tel:)/i.test(href)) continue;
      const url = abs(href);
      if (!url || !sameSite(url) || seen.has(url)) continue;
      let pathname; try { pathname = new URL(url).pathname; } catch (e) { continue; }
      if (!linkRe.test(url) || startExcl.test(pathname) || /list\.html|cate_no=|board_no=/i.test(url)) continue;
      let card = a;
      for (let i = 0; i < 5 && card && card.parentElement; i++) { if (card.querySelector && card.querySelector('img')) break; card = card.parentElement; }
      card = card || a;
      // 价格常在同级 description 块,不在图片卡内 → 外扩到单品容器(li/article/含 item·record·product·prd·goods),最多 4 级,避免升到整列表。
      let unit = card;
      for (let i = 0; i < 4 && unit.parentElement; i++) { if (/^(li|article)$/i.test(unit.tagName) || /item|record|product|prd|goods/i.test(unit.className || '')) break; unit = unit.parentElement; }
      const img = bestImg(card);
      const pr = parsePrice(unit.textContent);
      let title = (a.getAttribute('title') || '').trim() || (a.getAttribute('aria-label') || '').trim() || a.textContent.trim();
      if (title.length < 2 && card) { const h = card.querySelector('h1,h2,h3,h4,[class*="title"],[class*="name"]'); if (h) title = h.textContent.trim(); }
      if (title.length < 2) { const im = card.querySelector('img'); if (im) title = (im.getAttribute('alt') || '').trim(); }
      title = title.replace(/\s+/g, ' ').slice(0, 200);
      if (title.length < 2 || /^(quick view|add to cart|view details?|shop now|sold out|new|sale|더보기|장바구니|카트)$/i.test(title)) continue;
      seen.add(url);
      items.push({ externalId: (new URL(url).pathname + new URL(url).search).slice(0, 180), url, title, description: undefined, price: pr.amount, currency: pr.currency, imageUrls: img ? [img] : [] });
    }
    if (items.length) return { platform: 'dom-listing', brand: { domain, name: brandName() }, products: items };
  } catch (e) { /* fall through */ }

  return { platform: 'none', brand: { domain, name: brandName() }, products: [] };
}
