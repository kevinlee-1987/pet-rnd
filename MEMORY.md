# PetR&D 交接记忆

> 维护目的：让后续开发者或 agent 快速恢复上下文，避免重复摸底。开始任务仍需遵守 `AGENTS.md`，并阅读 `PRD.md`、`ARCHITECTURE.md`、`DECISIONS.md`、`PHASES.md`。

## ⚠ 产品方向(2026-07-14 转向,以此为准)

- Kevin 反馈原"填表式研发管理后台"方向不符预期。**新方向:向导式、AI 驱动、以图为主(Pinterest 式)的产品发现 SaaS**;用户=产品经理/电商运营。
- 核心入口 = **全球产品库**:两条来源(① NL 搜索,范围=用户提供的品牌/域名/官网;② 导入店铺/官网链接解析)→ 汇成产品库 → **AI 视觉解析 9 维**(品类/风格/色彩/材质/结构/功能/目标人群/价格档/卖点)→ 多维筛选 → 收藏进灵感板 → 向导后续(提炼方向→概念→开发资料)。
- 观感:浅底、Pinterest 视觉墙、克制产品级;新 UI 走 `AppShell`(`src/app/_shell/`),旧深色管理页保留但非主入口。
- 落地进度:**Slice 1(地基+产品库+AI 解析)、Slice 2(发现台 `/discover`+自动解析挂钩)已完成**。发现/导入产品→快照落库→自动入队 `ai.analyze-product`→带 9 维解析进 `/library`。
- 队列去重坑(已踩已修):BullMQ jobId 按 (tenant,type,idempotencyKey) 去重且 completed/failed 会保留(removeOnComplete/Fail),导致相同键无法重跑。① 解析键含 contentHash;② 自动入队必须先 `upsertQueuedJob` 建 Job 记录再 enqueue(否则 worker markRunning 报 Record not found);③ 手动「发现」用唯一 idempotencyKey 强制重跑。dev 清队列:`docker exec pet-rnd-redis redis-cli FLUSHALL`(只清 Redis,不动 Postgres)。
- 打磨顺序(Kevin 定「按顺序来」):#1 找相似 ✅。#2 真实视觉模型/真实抓取源(**暂缓,等 Kevin 给视觉模型厂商+API key、目标站点;`VisionProvider` 接口已就绪换实现即可**)。#3 后段向导 UI 统一(**进行中**:`AppShell` 两组导航+向导进度;机会/概念/项目列表页+创建表单;机会/概念/项目 列表+详情+全部 client 面板、灵感收藏页、灵感板 列表/详情/编辑器/创建表单 均已重皮 —— **#3 完成:`/`→/discover 重定向、SignInNotice 浅底,整条向导[发现台→产品库→灵感/灵感板→机会→概念→项目]全部新设计**;`brands` 已重皮进 AppShell、`source-products`→/library 重定向,**全站无深色页**)
- 供应链库 UI 已补回 **`/catalog`**(新设计,导航"供应链库"项;材料/配件/工艺/供应商 create+list,接 `PrismaCatalogRepository` + `/api/materials|components|processes|suppliers`)。`/library`=产品发现库、`/catalog`=供应链库,两者分开。。#4 发现台/产品库交互打磨 ✅(筛选联动 `analysisFilter(filters,exclude)`、`LibraryGrid` 客户端搜索+建议+多选批量收藏、卡片密度)。真语义仍为关键词提示,真实 embedding 待 #2。
- 重皮套路(dark→light):容器 `border-white/10 bg-white/[0.03]`→`border-line bg-sand-surface shadow-card`;输入 `border-white/10 bg-black/30 focus:border-emerald-300/60`→`border-line-strong bg-sand-s2 text-ink focus:border-brand`;主按钮 emerald 边框→`bg-brand text-white hover:bg-brand-ink`;文字 `text-neutral-400/500`→`text-ink-dim/ink-faint`;红字→`text-red-600`;页面包 `<AppShell active=…>`,去掉旧的内联返回/导航链接。
- 本地演示数据:`src/app/mock-source/mock-products.ts` 10 款中文名宠物用品;发现台触发发现即入库并自动解析。
- 概念原型 artifact(已获认可):四页可点击原型。之前建的机会/概念/项目/BOM/打样/IP 全链路(Phase 1–3 大部分)仍在,作为"向导后段",但 UI 要按新方向重做。

## 项目定位

- PetR&D 是 AI 原生宠物用品产品研发与供应链协同平台。
- 系统终点是确认样和生产就绪资料包，即 `PRODUCTION_READY`。
- 禁止扩展到电商铺货、Listing、订单、广告、ERP 库存财务、MES 车间控制。
- 外部产品和图片只能作为市场证据或参考素材，默认不是企业自有资产。

## 关键工程约束

- 技术栈：Next.js App Router、TypeScript strict、Tailwind、Prisma、PostgreSQL、BullMQ、Redis。
- 架构：模块化单体 + 独立 Worker，不提前拆微服务。
- 金额字段必须使用 Decimal。
- 外部发现、AI、生图、导出必须走队列。
- Cloudflare R2 路径必须以 `tenants/{tenantId}/` 开头。
- AI Provider 必须可替换，业务代码不得写死模型厂商。

## 安全铁律

- 所有业务对象必须归属租户，查询必须带 `tenantId`。
- `tenantId` 来自认证上下文，不接受客户端传入。
- Worker 必须重新校验租户归属。
- 严格机密内容不得发送给未批准的外部 AI 模型。
- ORANGE/RED IP 风险必须阻断对应研发门禁。

## 当前运行约定

- 本地 App 默认端口：`3417`。
- 本地 Postgres 端口：`55432`。
- 本地 Redis 端口：`56379`。
- 一键启动：`start-dev.bat`。
- 本地开发页面：`http://127.0.0.1:3417`。
- 主要业务页面：
  - `/brands`：品牌来源管理、发现任务、手动抓取。
  - `/source-products`：来源产品与快照列表，含「收藏为灵感」。
  - `/inspirations`：灵感收藏列表（REFERENCE_ONLY 引用）。
  - `/inspiration-boards`、`/inspiration-boards/[boardId]`：灵感板列表与详情。
  - `/opportunities`、`/opportunities/[opportunityId]`：机会列表与详情（状态流转 + 评分）。
  - `/concepts`、`/concepts/[conceptId]`：概念列表与详情（版本 + 评审流转）。
  - `/projects`、`/projects/[projectId]`：开发项目列表与详情（从概念转 · 状态流转 · 产品定义 · BOM · 供应商报价 · 样品打样 · IP 风险/放行）。
  - `/library`：供应链知识库（材料 / 配件 / 工艺 / 供应商）。
  - `/api/health`：应用健康检查。
  - `/api/ready`：数据库和 Redis 就绪检查。

## 已完成能力

- 项目骨架、Next.js 页面、API 路由、Tailwind 基础样式。
- Prisma 初始模型和 migration。
- 开发 seed：租户、Owner 用户、成员关系、示例品牌来源。
- BullMQ 队列生产端封装和独立 Worker。
- Job 记录仓储，支持 `QUEUED`、`RUNNING`、`DONE`、`FAILED` 回写。
- 品牌来源仓储和管理页面。
- `source.discover` 入队 API 与用例。
- `source.fetch-product` 入队 API 与用例。
- HTTP 产品页 Source Adapter。
- HTTP Sitemap Source Adapter。
- 来源产品不可变快照仓储。
- 本地 mock source：sitemap 和两个产品页面。
- 本地闭环已实测：sitemap 发现、产品页解析、Worker 写入 2 条来源产品快照。
- R2/S3 兼容对象存储适配器和契约测试脚本。
- Vitest 测试框架和首批单元测试。
- 真实认证与租户上下文：签名 cookie 会话 + `AuthContextResolver`，tenantId 只来自 `Membership`，客户端不可注入；写操作 capability 断言；页面未登录占位；dev-only 登录/登出路由。
- 灵感收藏入口：从来源快照收藏为 Inspiration，权利状态写死 `REFERENCE_ONLY`（用例层无入口标记为企业自有）；`/api/inspirations` + `/inspirations` 页 + 快照页「收藏为灵感」按钮。
- 灵感板：`InspirationBoardService` + `PrismaInspirationBoardRepository`，加入/移出幂等且逐操作校验租户；`/api/inspiration-boards`(+`/items`) + `/inspiration-boards` 列表/详情页。标签字段未做（schema 暂无）。
- 机会聚合：`OpportunityService`（从灵感建草稿/状态流转/评分）+ `PrismaOpportunityRepository`；状态机 `opportunity-state.ts`；能力 `opportunity.write`；`/api/opportunities`(+`/[id]` PATCH) + `/opportunities` 列表/详情页。Opportunity 已加 `score`(0–100)、`updatedAt`。
- 概念：新模块 `src/modules/innovation`。`ConceptService`（从 APPROVED 机会建概念含 v1 / 加版本 / 评审流转）+ `PrismaConceptRepository`；状态机 `concept-state.ts`（`DRAFT→EVALUATING→APPROVED|REJECTED→CONVERTED_TO_PROJECT`）；能力复用 `concept.generate`；`/api/concepts`(+`/[id]` PATCH、`/[id]/versions` POST) + `/concepts` 列表/详情页。ConceptVersion 是 v0.2「AI 3D 视觉探索」的挂载点。
- 概念→开发项目：`CreateProjectFromConceptService`（product-definition）+ `PrismaProjectConversionStore`：APPROVED 概念转项目，冻结最新 ConceptVersion 作 approvedConceptVersion，概念置 CONVERTED_TO_PROJECT，项目起始 PLANNING；`PrismaProjectRepository` 读取；`/api/projects`(+`/[id]` PATCH 复用 `ProjectTransitionService`) + `/projects` 列表/详情页。**Phase 1 主链路已通：灵感→灵感板→机会→概念→开发项目**。量产就绪门禁仍属 Phase 3。
- 产品定义：`ProductDefinitionService` + `PrismaProductDefinitionRepository`（product-definition 模块）；`ProductDefinitionVersion` 版本自增，冻结取代旧冻结（状态机 DRAFT→FROZEN→SUPERSEDED，至多一个当前冻结定义）；`/api/projects/[id]/definitions`(+`/[versionId]` PATCH freeze) + 项目详情页板块。补齐 Phase 1 主链路终点。
- AI 概念生图（2D）：`MockDesignAiProvider` + `EnqueueConceptImageUseCase` + `ConceptImageHandler`（worker）；生成落库为 GENERATED `Asset` + `ConceptAsset`(purpose=CONCEPT_IMAGE)，key 走 `concept-image` 分区；`/api/concept-images` + 概念详情页「AI 概念图」面板。能力 `concept.generate`。**Phase 1 全部完成**。
- Phase 2 供应链（模块 `src/modules/supply-chain`）：`CatalogService`（材料/配件/工艺属 bom.write、供应商属 supplier.write）+ `/library`；`BomService`（BOM 版本+行从库带单价+Prisma.Decimal 成本+DRAFT→FROZEN→SUPERSEDED 单一当前冻结）；`QuoteService`（SupplierQuote 版本自增、每供应商最新版、与冻结 BOM 目标成本 Δ、按总额升序）。项目详情页含 产品定义 / BOM / 供应商报价 三面板。API：`/api/materials|components|processes|suppliers`、`/api/projects/[id]/boms`、`/api/boms/[id]`(+`/lines`)、`/api/projects/[id]/quotes`。**Phase 2 全部完成**。
- v0.2 AI 3D 视觉探索：新模块 `src/modules/visual-3d`。异步链路（`EnqueueVisual3DGenerationUseCase`→队列 `ai.generate-3d-visual`→`Visual3DGenerateHandler`→`MockVisual3DProvider`）；`Visual3DConcept` 表（QUEUED/GENERATING/READY/FAILED）挂在 ConceptVersion 下。资产三分类守卫 `asset-classification.ts`（禁止晋升 ENGINEERING_FILE、不可制造）。渲染 key 走 `tenants/{t}/ai-3d-concept/` 分区；视觉材质预设与 Material 库解耦。`/api/visual-3d`(+`/[id]` PATCH 选中) + 概念详情页每版本 3D 面板（强制不可制造标注）。能力复用 `concept.generate`。真实生图/上传字节未接（mock 只产 key+元数据）。

## 重要文件索引

- `src/app/brands/page.tsx`：品牌来源管理页面。
- `src/app/source-products/page.tsx`：来源产品列表页面。
- `src/app/api/brands/route.ts`：品牌来源列表和创建。
- `src/app/api/brands/[brandId]/discover/route.ts`：来源发现任务入队。
- `src/app/api/brands/[brandId]/fetch-product/route.ts`：手动产品抓取任务入队。
- `src/modules/intelligence/application/enqueue-source-discovery.ts`：发现任务入队用例。
- `src/modules/intelligence/application/record-source-product-snapshot.ts`：来源产品快照记录用例。
- `src/workers/source/source-handlers.ts`：Worker 侧来源发现和抓取处理器。
- `src/modules/intelligence/infrastructure/http-sitemap-adapter.ts`：sitemap 发现适配器。
- `src/modules/intelligence/infrastructure/http-product-page-adapter.ts`：产品页解析适配器。
- `tests/domain-rules.test.ts`：领域不变量测试。
- `tests/source-use-cases.test.ts`：来源业务用例测试。
- `tests/auth-context.test.ts`：鉴权解析、越权、能力、token 签名测试。
- `src/modules/identity/application/auth-context-resolver.ts`：会话→AuthContext 解析（tenantId 只来自成员关系）。
- `src/modules/identity/infrastructure/signed-cookie-session-reader.ts`：HMAC 签名 cookie 会话与 dev fallback。
- `src/modules/identity/infrastructure/prisma-membership-directory.ts`：按 userId 查成员关系。
- `src/app/api/_shared/auth.ts`：`getServerAuthContext(request)`、`getPageAuthContext`、`failFromError` 接线。
- `src/modules/intelligence/application/save-inspiration-from-snapshot.ts`：收藏用例（强制 REFERENCE_ONLY）。
- `src/modules/intelligence/infrastructure/prisma-inspiration-repository.ts`：灵感仓储（租户过滤 + 引用资产）。
- `src/app/inspirations/page.tsx`、`src/app/source-products/collect-inspiration-button.tsx`：灵感列表页与收藏按钮。
- `tests/inspiration-use-cases.test.ts`：收藏用例测试。
- `src/modules/intelligence/application/inspiration-board-service.ts`：灵感板应用服务。
- `src/modules/intelligence/infrastructure/prisma-inspiration-board-repository.ts`：灵感板仓储（逐操作租户校验，addItem 幂等）。
- `src/app/inspiration-boards/`：列表页、详情页、创建表单、加入/移出编辑器。
- `tests/inspiration-board-service.test.ts`：灵感板服务测试。
- `src/modules/intelligence/domain/opportunity-state.ts`：机会状态机（对齐 PRD §11）。
- `src/modules/intelligence/application/opportunity-service.ts`：机会应用服务。
- `src/modules/intelligence/infrastructure/prisma-opportunity-repository.ts`：机会仓储（写操作 updateMany 带 tenantId）。
- `src/app/opportunities/`：列表页、详情页、创建表单、状态/评分编辑器。
- `tests/opportunity-service.test.ts`：机会服务测试。
- `src/modules/innovation/domain/concept-state.ts`：概念评审状态机。
- `src/modules/innovation/application/concept-service.ts`：概念应用服务。
- `src/modules/innovation/infrastructure/prisma-concept-repository.ts`：概念仓储（校验机会 APPROVED、版本自增）。
- `src/app/concepts/`：列表页、详情页、创建表单、版本/评审编辑器。
- `tests/concept-service.test.ts`：概念服务测试。
- `src/modules/product-definition/application/create-project-from-concept.ts`：概念转项目服务。
- `src/modules/product-definition/infrastructure/prisma-project-conversion-store.ts`：转换事务（冻结版本、转状态、P2002 处理）。
- `src/modules/product-definition/infrastructure/prisma-project-repository.ts`：项目读取仓储。
- `src/app/projects/`：列表页、详情页、创建表单、状态编辑器、状态标签。
- `tests/create-project-from-concept.test.ts`：转换服务测试。
- `src/modules/visual-3d/`：域(visual-3d/asset-classification)、mock provider、Prisma 仓储、入队/选中用例。
- `src/workers/visual-3d/visual-3d-handlers.ts`：3D 生成 worker handler（已在 `src/workers/index.ts` 注册）。
- `src/app/concepts/[conceptId]/visual-3d-panel.tsx`：概念详情页 3D 视觉面板。
- `tests/asset-classification.test.ts`、`tests/visual-3d.test.ts`：v0.2 测试。

## 常用命令

```powershell
npm run dev:infra
npm run db:migrate:deploy
npm run db:seed
npm run dev
npm run worker
npm run test
npm run test:domain
npm run prisma:validate
npm run typecheck
npm run lint
npm run build
npm run test:r2-contract
```

## 最近验证状态

- `npm run test` 通过：2 个测试文件，8 个测试。
- `npm run typecheck` 通过。
- `npm run lint` 通过。
- `npm run test:domain` 通过。
- `npm run prisma:validate` 通过。
- `npm run build` 通过。
- `npm run test:r2-contract` 在缺少 R2 环境变量时正常跳过。

## 已知问题

- 认证已具备签名 cookie 会话链路，但生产级身份提供方（OIDC/邮件魔链等）尚未接入；本地默认走 dev fallback，可用 `AUTH_ALLOW_DEV_FALLBACK=false` + `/api/dev/login` 验证真实链路。
- `npm audit` 提示 4 个 moderate 漏洞，尚未处理。
- R2 契约测试需要真实环境变量后才能执行完整验证。
- 真实外部来源连接器尚未接入，当前闭环使用本地 mock source。
- 灵感收藏、灵感板、机会、概念生成等 Phase 1 入口尚未实现。

## 下一步建议

1. ~~真实认证基础~~（已完成 P0-1：会话解析、tenantId 只来自成员关系、越权测试）。
2. ~~灵感收藏入口（P0-2）~~（已完成：`/api/inspirations` + `/inspirations` + 收藏按钮，强制 REFERENCE_ONLY）。
3. ~~灵感板~~、~~机会聚合~~、~~概念+评审状态机~~、~~概念→开发项目~~（均已完成，Phase 1 主链路已通）。
4. ~~v0.2 AI 3D 视觉探索~~、~~产品定义~~、~~AI 概念生图~~（均已完成）。**Phase 1 全部完成**。
5. **Phase 2 进行中**（模块 `src/modules/supply-chain`，相关表已在 schema，无需迁移）：
   - ~~Slice 1 供应链知识库~~（材料/配件/工艺/供应商 create+list，`/library`）已完成。
   - ~~Slice 2 BOM 版本+成本+冻结~~（`BomService`/`PrismaBomRepository`，行从库带出单价、Prisma.Decimal 精确成本、DRAFT→FROZEN→SUPERSEDED 单一当前冻结；项目详情页 BOM 面板）已完成。**「开发项目可形成冻结 BOM」验收达成**。
   - ~~Slice 3 询价/报价多供应商比较~~（`QuoteService`/`PrismaQuoteRepository`：SupplierQuote 版本自增、每供应商取最新版、与冻结 BOM 目标成本 Δ、按总额升序；项目详情页比较面板）已完成。
   - ✅ **Phase 2 全部完成**，验收「开发项目可形成冻结 BOM 并完成多供应商报价比较」达成。
6. **✅ Phase 3 全部完成 — 打样与 IP 闭环**：
   - Slice A 样品打样闭环（`SampleService`/`PrismaSampleRepository`，模块 `src/modules/sourcing-sampling`）。
   - Slice B IP 风险与复核（`IPService`/`PrismaIPRepository`：severity×likelihood→level、RiskStatus 机、`IPClearance`；项目详情页 IP 面板）。
   - Slice C 量产就绪门禁（系统终点闸门）：`ProductionGateService`(IP 模块) 汇总 8 项信号→`evaluateProductionGate`;`ProjectTransitionService` 在 →PRODUCTION_READY 前强制,不满足抛「未通过量产就绪门禁:…」;项目加 `testsPassed`/`ownershipComplete` 签核开关(`setGateFlags`,`/api/projects/[id]` PATCH)补齐两个无模型信号;项目详情"量产就绪门禁"面板(8 项 checklist + 签核)。**验收达成:只有满足全部门禁才能进 PRODUCTION_READY —— PRD 系统终点闭环完成。**
   - 后补(非阻塞):专用 Test 模型(现测试并入样品 review + 签核开关)、完整权属/许可/转让模型、来源权利/检索连接器。
6. 技术债：真实生图/上传字节未接（3D 与概念图目前 mock 只产 key+元数据）；`ai.analyze-reference` 参考分析入口未接 UI；生产级身份提供方未接；灵感/机会「标签」字段缺（需迁移）。
4. 接入 AI Provider mock 和队列任务，不直接调用外部模型；含 3D 视觉生成（仅视觉资产）。
5. 补 Worker 侧租户归属集成测试、真实 R2 环境契约验证和 CI 脚本。
