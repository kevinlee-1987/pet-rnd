# PetR&D Collector（Chrome 扩展）

在你的**真实浏览器会话**里抓取宠物品牌站产品，回传 PetR&D 全球产品库。
因为是真实浏览器发请求，能绕过 **Cloudflare / bot 封锁**——服务器抓不动的站（日本大牌、Cafe24、被 CF 挡的 Shopify/Woo）它能抓。

## 支持的站

- **Shopify**：读该站 `/products.json`（整站目录）
- **WooCommerce**：读 `/wp-json/wc/store/v1/products`（整站目录）
- **JSON-LD / OpenGraph**：抓当前产品页（单品）
- **普通列表页（DOM 兜底）**：自建站 / Cafe24 / 日站等无结构化数据的站，从列表页 DOM 里扒产品卡（链接+图+标题+价），自动排除分类/看板/账户等非产品链接。已在 Cafe24 实测通过。

## 安装

1. Chrome 打开 `chrome://extensions`
2. 右上角开「开发者模式」
3. 「加载已解压的扩展程序」→ 选这个 `extension/` 目录
4. 点扩展图标 → 展开「设置」：
   - **入库地址**：默认 `http://localhost:3417/api/ingest/products`
   - **令牌**：若后端配了 `INGEST_TOKEN` 就填一样的；开发未配可留空
   - 保存

## 用法

- 打开某宠物品牌官网（Shopify/Woo 随便哪个页面都行）→ 点扩展 → **「扫描本站并回传」**：自动翻页抓整站目录并入库。
- 非 Shopify/Woo 的站：打开某个**产品详情页** → **「本页」**：抓这一款。
- 入库后产品即进 PetR&D `/library`，自动触发 9 维解析。

## 说明

- 每站默认最多翻 10 页（设置里可调，Shopify 250/页、Woo 100/页）。
- 回传按 200 款一批分块，避免单请求过大。
- 入库走与「发现任务」相同的下游管线：upsert 品牌 → 记录快照 → 入队 AI 解析。
- 抓完后可在项目里跑 `scripts/map-categories.ts` / `narrow-hardware.ts` 做品类映射与清洗（与脚本导入的数据一致）。
