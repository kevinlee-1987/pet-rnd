# Progress

## 2026-07-13（下午）— 鉴权与 3D 视觉探索文档

- [x] PRD 升级到 v0.2：新增 AI 3D 视觉探索（§8.9），资产三分类 `AI_3D_CONCEPT`/`DESIGN_REFERENCE`/`ENGINEERING_FILE`，视觉材质与工程材料分离；同步 DECISIONS（D-008）、ARCHITECTURE、PHASES，新增 `docs/3D_VISUAL_CONCEPT.md`。
- [x] 实现真实认证与租户上下文（P0-1）：
  - 新增 `AuthContextResolver`，tenantId 一律来自 `MembershipDirectory`（服务端 DB），客户端不可注入。
  - `SignedCookieSessionReader`：HMAC 签名 cookie 会话 + 开发态 fallback；无效 token 不回退。
  - `PrismaMembershipDirectory` 按 userId 查成员关系。
  - 类型化鉴权错误 `UnauthorizedError(401)`/`ForbiddenError(403)`，路由统一 `failFromError` 映射。
  - 6 个 API 路由改为异步解析上下文，写操作加 `source.manage` 能力断言。
  - 页面用 `tryGetPageAuthContext` + `SignInNotice` 处理未登录/无权限。
  - 开发态 `/api/dev/login`、`/api/dev/logout` 验证真实 cookie 链路（生产 404）。
- [x] 新增 `tests/auth-context.test.ts`：未认证、无成员、跨租户越权、requestedTenantId 命中、能力不足、伪造/篡改 token 共 17 例。
- [x] 实现灵感收藏入口（P0-2）：
  - 灵感域 `inspiration.ts`（`InspirationRepository`、`REFERENCE_ONLY` 常量）。
  - `SaveInspirationFromSnapshotUseCase`：要求 `inspiration.write`，权利状态写死 `REFERENCE_ONLY`，审计。
  - `PrismaInspirationRepository`：事务内按 `{id,tenantId}` 查快照，创建 InspirationItem + EXTERNAL_REFERENCE Asset(REFERENCE_ONLY) + 关联。
  - `/api/inspirations` GET/POST；`/source-products` 每快照「收藏为灵感」按钮；新增 `/inspirations` 列表页。
  - `tests/inspiration-use-cases.test.ts`：能力、租户传递、强制 REFERENCE_ONLY、审计、空 ID 共 4 例。
- [x] 实现灵感板（InspirationBoard）：
  - 域 `inspiration-board.ts` + `PrismaInspirationBoardRepository`（create/list/getDetail/addItem/removeItem，逐操作校验租户，addItem 幂等）。
  - `InspirationBoardService`：create/addItem/removeItem，`inspiration.write` 能力 + 审计。
  - `/api/inspiration-boards` GET/POST、`/api/inspiration-boards/[boardId]/items` POST/DELETE。
  - 页面：`/inspiration-boards` 列表+创建、`/inspiration-boards/[boardId]` 详情+加入/移出编辑器。
  - `tests/inspiration-board-service.test.ts` 共 6 例。
- [x] 实现机会聚合（Opportunity）：
  - 迁移 `20260713093739_add_opportunity_score`：Opportunity 加 `score Int?`、`updatedAt`。
  - 能力新增 `opportunity.write`（授予 OWNER/ADMIN/PRODUCT_MANAGER/DESIGNER）。
  - 状态机 `opportunity-state.ts`（对齐 PRD §11，复用 `assertTransition`）。
  - `OpportunityService`：从灵感建草稿（去重+逐灵感租户校验+建证据）、状态流转、评分 0–100；能力+审计。
  - `PrismaOpportunityRepository`：create/list/getDetail/getStatus/updateStatus/updateScore，写操作 updateMany 带 tenantId。
  - `/api/opportunities` GET/POST、`/api/opportunities/[id]` PATCH；`/opportunities` 列表+从灵感建、`/opportunities/[id]` 详情+状态+评分。
  - `tests/opportunity-service.test.ts` 共 10 例（能力/去重/非法流转/评分校验/审计）。
  - 实机验证：snapshot→inspiration→opportunity，DRAFT→APPROVED 拒 400、DRAFT→RESEARCHING 200、score=150 拒 400、score=82 通过。
- [x] 实现概念（Concept / ConceptVersion）与评审状态机：
  - 新模块 `src/modules/innovation`：`concept-state.ts`（`DRAFT→EVALUATING→APPROVED|REJECTED→CONVERTED_TO_PROJECT`）、`concept.ts` 契约。
  - `ConceptService`：从 APPROVED 机会建概念（含 v1）、加版本（版本自增）、评审流转；能力 `concept.generate` + 审计。
  - `PrismaConceptRepository`：事务校验机会 APPROVED、建 ConceptVersion、`aggregate` 求最大版本自增、updateMany 带 tenantId。
  - `/api/concepts` GET/POST、`/api/concepts/[id]` PATCH、`/api/concepts/[id]/versions` POST；`/concepts` 列表+从 APPROVED 机会建、`/concepts/[id]` 详情+版本+评审流转（详情页标注「视觉概念不可用于制造」）。
  - `tests/concept-service.test.ts` 共 9 例。
  - 实机验证：机会→APPROVED→建概念(v1)→加版本(v2)，DRAFT→CONVERTED 拒 400、EVALUATING→APPROVED→CONVERTED 通过，从 DRAFT 机会建概念拒 400。
- [x] 实现概念→开发项目转换（打通 Phase 1 主链路终点）：
  - `project-state.ts` 加 `allowedProjectTransitions`/`isProjectStatus`；`project.ts` 读取+转换契约。
  - `CreateProjectFromConceptService`：project.write 能力；要求概念 APPROVED 且有版本；冻结最新版本作 approvedConceptVersion、概念置 CONVERTED_TO_PROJECT、项目起始 PLANNING；审计。
  - `PrismaProjectConversionStore`：事务内二次校验 APPROVED、建项目、冻结版本、转概念状态，P2002→「项目编号已存在」。
  - `PrismaProjectRepository`：list/getDetail。
  - `/api/projects` GET/POST、`/api/projects/[id]` PATCH（复用 `ProjectTransitionService`）；`/projects` 列表+从 APPROVED 概念建、`/projects/[id]` 详情+状态流转。
  - `tests/create-project-from-concept.test.ts` 共 6 例。
  - 实机验证：APPROVED 概念→建项目→概念转 CONVERTED_TO_PROJECT、重复转换拒 400、项目 PLANNING→DESIGNING 通过、非法跳 PRODUCTION_READY 拒 400。
- [x] 实现 v0.2 AI 3D 视觉探索（新模块 `src/modules/visual-3d`）：
  - 迁移 `20260713103821_add_visual_3d_concept`：`Visual3DConcept` 模型 + `Visual3DStatus` 枚举 + ConceptVersion 反向关系。
  - `asset-classification.ts`：三分类 `AI_3D_CONCEPT`/`DESIGN_REFERENCE`/`ENGINEERING_FILE`，禁止晋升为工程文件、不可制造守卫、强制标注文案。
  - `MockVisual3DProvider`：确定性多角度渲染（front/back/left/top，key 走 `ai-3d-concept` 分区）+ 视觉材质预设（与材料库解耦）+ 生成元数据（model/cost）。
  - `EnqueueVisual3DGenerationUseCase`（concept.generate 能力、校验 ConceptVersion 租户、建 QUEUED + 入队 `ai.generate-3d-visual`）、`SelectVisual3DUseCase`、`Visual3DGenerateHandler`（markGenerating→provider→markReady/markFailed），worker 已注册。
  - `/api/visual-3d` GET/POST、`/api/visual-3d/[id]` PATCH；概念详情页每版本挂 3D 视觉面板（生成/刷新/选中 + 强制「不可用于制造」标注）。
  - `tests/asset-classification.test.ts`(6) + `tests/visual-3d.test.ts`(7)。
  - 实机异步验证：入队 202→worker 生成 READY→4 角度渲染 + key 落 ai-3d-concept 分区 + 视觉材质预设 + model/cost 可追溯→选中成功→非法 ConceptVersion 拒 400。
- [x] 实现产品定义（ProductDefinitionVersion，补齐 Phase 1 主链路终点，无需迁移）：
  - `definition-version-state.ts`（DRAFT→FROZEN→SUPERSEDED）；`product-definition.ts` 契约。
  - `ProductDefinitionService`：project.write 能力；版本自增；冻结时把同项目其它 FROZEN 置 SUPERSEDED（保证至多一个当前冻结定义）；审计。
  - `PrismaProductDefinitionRepository`：projectExists/createVersion/freezeVersion(事务)/listByProject/getStatus。
  - `/api/projects/[id]/definitions` GET/POST、`/definitions/[versionId]` PATCH(freeze)；项目详情页产品定义板块（建版本+冻结）。
  - `tests/product-definition-service.test.ts` 共 6 例。
  - 实机验证：建 v1/v2→冻结 v1→冻结 v2 使 v1 SUPERSEDED、FROZEN 恒为 1、重复冻结拒 400、空规格拒 400。
- [x] 实现 AI 概念生图（2D 创意工作台核心，无需迁移，复用 Asset + ConceptAsset）：
  - `MockDesignAiProvider`（analyzeReferences/generateDirections/generateConcept/editConcept）；`concept-image.ts` 契约。
  - `EnqueueConceptImageUseCase`（concept.generate、校验 ConceptVersion 租户、入队 `ai.generate-concept`）、`ConceptImageHandler`（provider 生图→建 GENERATED Asset + ConceptAsset(purpose=CONCEPT_IMAGE)→审计），worker 已注册。
  - `PrismaConceptImageRepository`：事务建资产+关联，key 走 `concept-image` 分区。
  - `/api/concept-images` GET/POST；概念详情页每版本加「AI 概念图」面板（生成/刷新 + GENERATED 标注 + 「可编辑建议，非工程/法律结论」）。
  - `tests/concept-image.test.ts` 共 5 例。
  - 实机异步验证：入队 202→worker 生成 2 张 GENERATED 资产→key 落 concept-image 分区→非法 ConceptVersion 拒 400。
- ✅ Phase 1 全部完成：来源灵感 · 灵感板 · 机会 · 概念(评审+AI 概念图+3D 视觉) · 开发项目 · 产品定义。

## Phase 2 — 可制造方案（进行中）

- [x] Slice 1 供应链知识库（新模块 `src/modules/supply-chain`，无需迁移）：
  - `CatalogService`：createMaterial/Component/Process（bom.write）、createSupplier（supplier.write），字段/成本/评分校验 + 审计。
  - `PrismaCatalogRepository`：四类 create/list，code 唯一 P2002→友好错误，Decimal 成本/评分转字符串。
  - `/api/materials` `/api/components` `/api/processes` `/api/suppliers`（各 GET/POST）；`/library` 页面四库分区（建条目+列表）。
  - 首页导航改为研发主链路 + 供应链知识库入口。
  - `tests/catalog-service.test.ts` 共 7 例（能力分权、字段/成本/评分校验）。
  - 实机验证：四类创建 201、重复 code 拒 400、评分>5 拒 400、Decimal 成本正确。
- [x] Slice 2 BOM 版本 + 成本 + 冻结（无需迁移）：
  - `bom-version-state.ts`（DRAFT→FROZEN→SUPERSEDED）；`bom.ts` 契约（行成本=数量×单价×(1+损耗)）。
  - `BomService`：bom.write 能力；建版本自增；加行仅 DRAFT、行类型/数量/成本校验、CUSTOM 必填名称；冻结；审计。
  - `PrismaBomRepository`：加行时从 Material/Component/Process 库带出名称与单价，`Prisma.Decimal` 精确计算并回写 totalCost，冻结时取代同项目旧 FROZEN。
  - `/api/projects/[id]/boms` GET/POST、`/api/boms/[bomId]` GET/PATCH(freeze)、`/api/boms/[bomId]/lines` POST；项目详情页 BOM 面板（版本/加行/冻结/成本表）。
  - `tests/bom-service.test.ts` 共 8 例。
  - 实机验证：MATERIAL 行从库带出单价 → 2×10×1.1=22、CUSTOM 3×1.5 → 总 26.5（无浮点误差）、冻结后加行拒 400、v2 冻结使 v1 SUPERSEDED、FROZEN 恒为 1。
- [x] Slice 3 询价/报价多供应商比较（无需迁移）：
  - `quote.ts` 契约；`QuoteService`（createQuote 属 supplier.write、totalCost/费用/MOQ/交期校验、审计；getComparison 读取）。
  - `PrismaQuoteRepository`：SupplierQuote 版本自增（按 supplier+project）、校验项目/供应商租户、`compareByProject` 取每供应商最新版 + 与冻结 BOM 目标成本 `Prisma.Decimal` 差异、按总额升序。
  - `/api/projects/[id]/quotes` GET(比较)/POST(建报价)；项目详情页供应商报价比较面板（比较表 + Δ目标 + 建报价选供应商）。
  - `tests/quote-service.test.ts` 共 5 例。
  - 实机验证：两供应商报价、乙厂 v1→v2 版本自增、比较取最新版、按总额升序、Δ目标精确（24-5=19 / 30-5=25）、总额=0 拒 400。
- ✅ **Phase 2 全部完成**：供应链知识库 · BOM 版本+成本+冻结 · 多供应商报价比较。验收达成。

## Phase 3 — 打样与 IP 闭环（进行中）

- [x] Slice A 样品打样闭环（新模块 `src/modules/sourcing-sampling`，无需迁移）：
  - `sample-state.ts`（REQUESTED→IN_PRODUCTION→RECEIVED→UNDER_REVIEW→APPROVED|REVISION_REQUIRED|REJECTED，REVISION_REQUIRED→IN_PRODUCTION 返工）；`sample.ts` 契约。
  - `SampleService`：sample.write 能力；建样品校验供应商/定义/BOM 同项目租户且**定义与 BOM 均为 FROZEN**；版本自增；状态机流转；评审结论+问题写 review；审计。
  - `PrismaSampleRepository`：createSample(事务校验冻结)、getStatus/updateStatus/setReview/listByProject/approvedSampleId（供门禁）。
  - `/api/projects/[id]/samples` GET/POST、`/api/samples/[sampleId]` PATCH(状态+评审)；项目详情页样品面板（选冻结定义/BOM/供应商、流转、评审）。
  - `tests/sample-service.test.ts` 共 9 例。
  - 实机验证：引用冻结 def/bom 建样品 201、DRAFT 定义打样拒 400、REQUESTED→APPROVED 非法拒 400、生命周期至 APPROVED、评审+问题持久化。
- [x] Slice B IP 风险与复核（无需迁移）：
  - `ip-risk.ts`：严重度×可能性→score→level（GREEN<5≤YELLOW<10≤ORANGE<15≤RED）；RiskStatus 机（OPEN→MITIGATING/LEGAL_REVIEW/ACCEPTED/BLOCKED→CLEARED，ACCEPTED/CLEARED 为已解决）；`openRiskLevels`/`latestClearanceId` 供门禁。
  - `IPService`：ip.review 能力；评估风险(1–5 校验+算等级)、风险状态流转、记录放行(reviewerId 来自上下文)、审计。
  - `PrismaIPRepository`：风险 create/status/list/openRiskLevels、放行 create/list/latest。
  - `/api/projects/[id]/ip-risks` GET/POST、`/api/ip-risks/[riskId]` PATCH、`/api/projects/[id]/ip-clearances` GET/POST；项目详情页 IP 面板（风险等级色+流转、放行、ORANGE/RED 未关闭告警）。
  - `tests/ip-service.test.ts` 共 8 例（评分等级映射、能力、非法流转、放行）。
  - 实机验证：YELLOW(6)/RED(20) 等级、severity=6 拒 400、OPEN→CLEARED 非法拒 400、RED 经 LEGAL_REVIEW→CLEARED、放行记录。

## 2026-07-13

- [x] 冻结产品边界、PRD、架构决策和阶段任务。
- [x] 创建 Next.js 16、React 19、TypeScript strict、Tailwind 项目骨架。
- [x] 建立 Prisma 核心领域模型：来源、灵感、机会、概念、项目、产品定义、材料、配件、工艺、BOM、供应商、报价、样品和 IP。
- [x] 建立项目状态机、IP 量产门禁、AI Provider、Source Adapter 和租户存储路径规则。
- [x] 接入 BullMQ 独立 Worker 入口。
- [x] 增加认证上下文、capability、租户作用域、审计事件和队列任务契约。
- [x] 增加 Prisma 客户端、租户记录保护、审计持久化、状态流转日志和 BullMQ 生产端封装。
- [x] 生成初始 Prisma migration，并实现 Cloudflare R2/S3 兼容对象存储适配器。
- [x] 增加品牌来源仓储、Job 记录仓储，以及来源发现任务入队用例。
- [x] 增加来源产品快照仓储、稳定内容哈希，以及记录不可变快照用例。
- [x] 增加 Worker 任务路由、来源发现和来源产品抓取 handler 契约。
- [x] 接入最小 HTTP 产品页 Source Adapter，并让 `source.fetch-product` 可记录来源产品快照。
- [x] 接入 HTTP Sitemap 发现 adapter，并让 `source.discover` 可批量记录来源产品快照。
- [x] 增加 R2 契约测试脚本和数据库迁移执行脚本。
- [x] 增加本地端到端开发环境编排：PostgreSQL、Redis、迁移、App 和 Worker 启动说明。
- [x] 增加 Windows 一键开发启动脚本 `start-dev.bat`。
- [x] 将一键启动默认前端端口调整为 `3417`，并支持 `PET_RND_PORT` 覆盖。
- [x] 将本地 Postgres/Redis 端口调整为 `55432`/`56379`，规避常见端口占用。
- [x] 将本地数据库和 Redis 连接地址固定为 `127.0.0.1`，规避 Windows IPv6 localhost 解析问题。
- [x] 增加 `/api/health` 和 `/api/ready` 后端健康检查，并在首页暴露状态入口。
- [x] 增加开发 seed 数据：租户、Owner 用户、成员关系和示例品牌来源。
- [x] 增加首个业务 API：品牌来源列表、发现任务入队、任务列表。
- [x] 增加品牌来源管理页面，可触发发现任务并查看最近 Job 状态。
- [x] 增加品牌来源创建/编辑 API 和页面表单。
- [x] 增加来源产品快照 API 和列表页面。
- [x] 增加手动抓取产品 URL API 和品牌页表单入口。
- [x] 增加 Worker Job 状态回写：RUNNING、DONE、FAILED，并在品牌页展示任务结果摘要。
- [x] 实测 Worker 消费队列任务并回写 FAILED 状态与错误信息。
- [x] 增加本地 mock source sitemap 和产品页，seed 品牌默认指向本地 mock 来源。
- [x] 实测本地 mock source 闭环：sitemap 发现、产品页解析、Worker 写入 2 条来源产品快照。
- [x] 修复应用页面、Worker 和领域规则验证脚本中的错误编码文案。
- [x] 接入 Vitest 测试框架，增加 `npm run test` 回归入口。
- [x] 增加首批单元测试：领域不变量、租户存储路径、队列幂等 ID、IP 量产门禁、来源发现入队和来源产品快照用例。
- [x] 修复状态机、IP 门禁、来源用例、队列契约和租户存储路径中的错误编码文案。
- [x] 增加 `MEMORY.md` 交接记忆文档和 `TODO.md` 待办清单。
- [ ] Phase 0 继续：真实认证和灵感收藏入口。

## 2026-07-14 — 产品方向转向:AI 产品发现(新)

- 与 Kevin 对齐:目标用户=产品经理/电商运营;产品=**向导式、AI 驱动、以图为主(Pinterest 式)的产品发现 SaaS**。此前的"填表式研发后台"方向不符合预期,已转向。
- 概念原型 artifact(发现台/产品库/详情/灵感板,可点击)已获认可("这版还不错")。
- [x] Slice 1 地基 + 全球产品库 + AI 视觉解析(落地):
  - 迁移 `20260713161219_add_product_analysis`:`ProductAnalysis`(9 维,可筛选列 category/style/priceTier/audience/material + 数组 colorPalette/tags)。
  - 新模块 `src/modules/product-library`:`MockVisionProvider`(确定性 9 维,按标题散列+关键词推品类)、`PrismaProductAnalysisRepository`、`PrismaProductLibraryRepository`(faceted 查询/facets groupBy/详情)。
  - 异步:`EnqueueProductAnalysisUseCase`(source.manage)+ `ProductAnalysisHandler`(worker 已注册,job `ai.analyze-product`)。
  - `/api/products`(faceted 列表+facets+total)、`/api/products/[id]`(详情 GET / 触发解析 POST)。
  - **新设计系统**:Tailwind 加品牌色(jade + 浅底 sand + ink);`AppShell`(左 rail + 顶部搜索 + 向导进度,浅底,旧深色页面不受影响);`ProductThumb`(用提取色板作占位图渐变)。
  - `/library`(瀑布流 + 多维筛选[server 查询参数] + 收藏)、`/products/[id]`(9 维解析 + 收藏进灵感板[复用 /api/inspirations]+ 重新解析)。
  - `tests/product-analysis.test.ts` 共 6 例。
  - 实机验证:2 个真实来源产品→触发解析→worker 写 9 维→产品库卡片显示品类/风格/价格+色板→facets 与筛选生效→详情 9 维;`/library`、`/products/[id]` 页面 200 渲染。
- 说明:真实版产品图为抓取照片(现为占位色板渐变);真实视觉模型替换 mock 为后续。
- [x] Slice 2 发现台 + 自动解析挂钩:
  - **自动解析挂钩**:source handlers 加 `SnapshotAnalysisEnqueuer`,快照落库后自动入队 `ai.analyze-product`;worker 注入队列 enqueuer。发现/导入的产品自动带 AI 解析进产品库。
  - 关键修复:① 解析 job 幂等键含 contentHash(内容变才重解析);② enqueuer 必须先 `upsertQueuedJob` 建 Job 记录再入队(否则 worker markRunning 找不到记录而失败);③ 发现台「发现」按钮用唯一 idempotencyKey 强制重跑(否则被已完成任务去重)。
  - `/discover` 发现台(新设计系统):NL 搜索框 + 品牌/域名范围 chips + 导入链接 + 正在跑 SKILL + 派发记录 → 去产品库。
  - 实机验证:发现台触发发现 → 产品快照落库 → 自动解析 → `/library` 显示 2/2 已解析(品类/风格/价格)+ facets 生效。
- 说明:发现台的 NL 查询目前作关键词提示,跑你配置的来源连接器;真实语义/全网搜索后置。
- [x] 找相似(打磨方向 #1):`similarity.ts` 属性相似打分(品类5/风格3/价格2/人群2/材质2/标签1/配色1 加权重叠);`PrismaProductLibraryRepository.findSimilar`;`/products/[id]` 加"找相似"网格。`tests/similarity.test.ts` 5 例。真实视觉 embedding 相似待接真实视觉模型。
- [x] 丰富本地 mock 源:`src/app/mock-source/mock-products.ts` 10 款中文名宠物用品(含品类关键词),sitemap/产品页引用。实机:发现→12 产品全解析→facets(宠物窝×4/喂养器具×4…)→找相似出 8 个同类。
- [x] #3 后段向导 UI 统一(第一增量):`AppShell` 扩为两组导航(工作台:发现台/产品库/灵感板 · 开发向导:机会/概念/项目)+ 向导进度随 active 步骤高亮;机会/概念/项目**三个列表页 + 各自创建表单**搬进新浅底设计系统。实机:5 个管线页 200 渲染、新外壳生效。
  - 未完(下一增量):项目详情 6 面板 + 灵感/灵感板页仍为旧深色,逐步重皮。
- [x] #3 第二增量:**机会详情 + 概念详情**及其全部 client 面板重皮(concept-editor / concept-image-panel / visual-3d-panel / opportunity-editor)。dark→light 用脚本批量映射(见 MEMORY 套路)。实机两详情页 200、新外壳、无残留深色类。
  - 剩:项目详情(6 面板)、灵感/灵感板页。
- [x] #3 第三增量:**项目详情整页 + 6 个 client 面板**(project-status-editor / definition / bom / quote / sample / ip)重皮。语义色映射(状态绿=brand-soft、警告 amber-100/700、危险 red-100/700、IP 等级 RED/ORANGE/YELLOW/GREEN 对应浅色)。实机项目详情 200、新外壳、无残留深色。**整条开发向导(机会/概念/项目 列表+详情)已全部进新设计**。
- [x] #3 收尾:灵感收藏页 + 灵感板(列表/详情/board-items-editor/board-create-form)重皮。实机三页 200、新外壳、无残留深色。**#3 基本完成:整条向导(发现台→产品库→灵感/灵感板→机会→概念→项目 列表+详情)全部新设计。**
- [x] #3 收首页:`/` 重定向到 `/discover`(307,工作台即首页);`SignInNotice` 重皮浅底。**#3 完成:从 `/` 到每个向导页全程新设计。**仅剩旧二线管理页 `brands`/`source-products` 深色(不在向导导航,可选清理)。

## 2026-07-14（下午）— #4 发现台/产品库交互打磨

- [x] **筛选联动**:`facets(tenantId, filters)` 改为逐维度按"其它已选筛选"计数、排除本维度自身(`analysisFilter(filters, exclude)`)。实机:选 category 后 style facets 联动收窄、category 仍全量可切换。`tests/facet-linkage.test.ts` 4 例。
- [x] **LibraryGrid**(客户端网格):① 搜索框(标题/品类/风格/材质/价格/品牌关键词实时过滤 + "试试" 高频品类/风格建议)；② 多选模式 + 卡片 checkbox + 底部"批量收藏进灵感板"动作条(循环 `/api/inspirations`)+ toast；③ 卡片信息密度(品类/风格/材质 chips、选中 ring、价格档角标)。
- ProductCard 增 `material` 维度(domain+repo+findSimilar 同步)。首页 `/`→/discover、SignInNotice 浅底(上一轮)。
- 实机:facet 联动、搜索过滤、多选/批量收藏动作条、卡片密度均正常;库页 200。
- 说明:"真语义搜索"目前为关键词过滤 + 建议(交互式智能提示);真实 embedding 语义留待 #2 接真实模型。
- [x] 清掉最后两个深色页:`brands` 重皮进 AppShell(active=discover,"品牌/域名来源"配置)；`source-products` 重定向到 `/library`(已被产品库取代)。删除孤儿 `collect-inspiration-button.tsx`、`library/catalog-form.tsx`。**全站 src/app 再无深色类。**
- ⚠ 发现历史遗留:新方向把产品库放在 `/library`,覆盖了 Phase 2 供应链知识库的 `/library` 页面。
- [x] 供应链库 UI 补回 `/catalog`(新设计):`AppShell` 加"供应链库"导航项;重建 `CatalogForm`(浅底)+ 页面四库(材料/配件/工艺/供应商)create+list,接现有 `PrismaCatalogRepository` 与 `/api/*`;项目报价面板"去供应链库"链到 /catalog。实机 /catalog 200、四库、建条目 201。供应链库 UI 复位。

- [x] Phase 3 Slice C 量产就绪门禁(系统终点闸门):
  - 迁移 `20260714021010_add_project_gate_flags`:DevelopmentProject 加 `testsPassed`/`ownershipComplete`(默认 false,授权人签核)。
  - `ProductionGateService`(IP 模块):跨模块汇总 8 项信号(已批准概念版本/冻结定义/冻结BOM/已批准样品/测试签核/权属签核/IP放行/无未关闭 ORANGE·RED)→ `evaluateProductionGate`,返回 allowed+reasons+signals。
  - `ProjectTransitionService`:→PRODUCTION_READY 前强制门禁,不满足抛「未通过量产就绪门禁:…原因」;新增 `setGateFlags`(project.write)。
  - `/api/projects/[id]` PATCH 支持 { testsPassed / ownershipComplete } 签核;项目详情"量产就绪门禁"面板(8 项 checklist ✓/! + 签核开关 + 通过状态)。
  - `tests/production-gate.test.ts` 6 例(全过/GREEN·YELLOW 可放行/ORANGE·RED 拦/逐项缺失原因/多原因累加)。
  - 实机:项目→READY_FOR_PRODUCTION→PRODUCTION_READY 被拒(flags off 列 2 原因;加 OPEN ORANGE 列高风险原因)→签核+解除风险后放行 200、状态 PRODUCTION_READY。
  - ✅ **Phase 3 完成**:样品打样 · IP 风险与复核 · 量产就绪门禁。验收「只有满足全部门禁的项目才能进入 PRODUCTION_READY」达成。

- [x] 体验打磨(#2):
  - **门禁↔状态按钮联动**:项目详情把 `gate.allowed`/未满足项数传给 `ProjectStatusEditor`;门禁未通过时 →PRODUCTION_READY 按钮禁用+🔒+提示"N 项门禁未满足,见下方门禁面板"。
  - **收藏→机会引导**:灵感收藏页有灵感时显著 CTA「提炼机会 →/opportunities」;LibraryGrid 批量收藏 toast 加"去灵感板"链接。
  - **发现台流式结果**:`DiscoveryConsole` 触发发现后轮询 `/api/products`(12×2s),展示"产品流入中…已入库 +N 款"实时计数 + 最新产品卡片流入预览条(色板缩略 + 品类/解析中)。
  - 实机:三处渲染正常(灵感 CTA、发现台 console、项目详情门禁面板+状态编辑器)。

- [x] #2 真实视觉/LLM 模型集成(env 驱动,未配置回退 mock):
  - `RemoteVisionProvider`(OpenAI 兼容 chat/completions,覆盖 Qwen-VL/GPT-4o 等;标题+描述[+imageUrls 多模态]→9 维 JSON,response_format json_object)。
  - `coerceAnalysis` 纯函数归一模型输出(缺字段安全默认、hex 校验/补 #、非对象兜底)——`tests/remote-vision.test.ts` 4 例。
  - `createVisionProvider()` 工厂:VISION_API_KEY+BASE_URL+MODEL 齐→真模型,否则 MockVisionProvider;worker 改用工厂。
  - `.env.example` 加 VISION_* 说明(Qwen-VL / GPT-4o 示例)。
  - 激活方式:`.env` 填三项 + 重启 worker → 发现/重新解析即用真模型。真实抓取真图待给目标域名(另建连接器)。

- [x] 模型配置中心(可视化多模型接入,`/settings/models`,系统导航):
  - 新表 `VisionModelConfig`(租户级,多条,单活动;`VisionVendor`/`VisionTestStatus` 枚举)+ 迁移 `add_vision_model_config`。
  - API Key 加密入库:`secret-cipher.ts` AES-256-GCM(密钥来自 `VISION_CONFIG_SECRET` 或 `AUTH_SESSION_SECRET`),明文永不回前端,列表只回 `apiKeyLast4`。
  - 厂商预设(选厂商自动填 baseUrl+建议模型):阿里 Qwen-VL / 字节豆包(火山方舟)/ 谷歌 Gemini(OpenAI 兼容端点)/ OpenAI / 自定义。全走 OpenAI 兼容,复用 `RemoteVisionProvider`。
  - 模块 `vision-config`(domain/application/infrastructure):CRUD + 激活(单活动事务)+ 连通测试(真调一次样本,写回 lastTest*);服务 gate 于 `tenant.manage`(仅 OWNER/ADMIN),全写审计。
  - worker 改为按租户解析:`createTenantVisionResolver`(活动配置 > env VISION_* > mock),`ProductAnalysisHandler` 每任务解析,配置改动即时生效免重启。
  - 冒烟(3417):建/掩码回显/防泄漏/激活/真连通测试(假 key→失败并记录)/删除全通;`/settings/models` 200。测试 147 通过(新增 cipher 4 例),typecheck/lint/build 全绿。

- [x] 模型配置中心重构为「多厂商官方接口 + 能力绑定 + 3D 配置位」(替换上一版 vision-config):
  - 数据模型:`AiProviderConfig`(租户×厂商唯一:key 密文/enabled/fetchedModels/lastTest*/baseUrl)+ `AiCapabilityBinding`(vision/image/three_d → provider+model)。迁移 `replace_vision_config_with_ai_providers`。
  - 官方接口客户端(移植 ec-kevinai/llm.ts):openai/deepseek/qwen/doubao 走 `/chat/completions`,claude 走原生 `/v1/messages`,gemini 走 `:generateContent`;`/models` 拉真实可用模型,`ping` 测连通,`analyzeVision`→9 维。
  - 六家 LLM/视觉(Gemini/OpenAI/Claude/DeepSeek/Qwen-VL/豆包)+ 三家 3D(Tripo/Meshy/Rodin)+ 自定义,`PROVIDER_CATALOG` 统一元数据(label/申请密钥URL/默认端点/建议模型/是否支持视觉)。
  - UI 卡片式(参考截图):每厂商开关滑块启用、申请密钥↗、粘贴 key→保存密钥/清除/测试连通、↻用 key 拉取可用模型、连通结果徽标;底部「能力→模型绑定」三行下拉(视觉解析/概念生图/3D)。
  - 服务 gate 于 `tenant.manage`,全写审计;worker 改按 vision 绑定解析(绑定>env VISION_*>mock),即时生效免重启。3D 后端暂 mock,配置位就绪。
  - 冒烟(3417):10 厂商+3 绑定视图/存 key 掩码/防泄漏/官方接口真连通(假 key→DashScope 401)/存绑定/错类型绑定拒绝/清除全通;`/settings/models` 200。测试 147 通过,typecheck/lint/build 全绿。

- [x] 真实抓取源:Shopify products.json 适配器(解了长期 blocked 的「真实抓取源」):
  - `ShopifyProductsAdapter`(type `shopify-products`):读公开 `/products.json`(标题/描述/多图/变体价/标签),分页 cursor;注册进 registry。品牌 policy `{ adapterType:'shopify-products', domain, currency, limit }`。
  - `scripts/import-shopify-brands.ts`:批量 upsert 品牌 + 入队 `source.discover`,走既有 discover→snapshot→自动 9 维解析管线。
  - 实测用户给的 85 域名:**32 家是 Shopify(products.json 直接可拿)**,单站 28–450 款,粗估几千款;JP/KR/自建平台(53 家)需另做适配器(Rakuten/Cafe24/BASE/WooCommerce/sitemap 兜底)。
  - 冒烟:导入 fabdog/diggs/sleepypod → 库内 52 款真实产品,真图(Sleepypod Air USD214.99·32图)、真价、标签落库,自动解析产出品类。
  - **技术债**:`prisma-source-product-repository.recordSnapshot` 只落 `payload.raw`,丢弃归一 imageUrls/price 结构 → 已在 Shopify 适配器把 imageUrls 塞进 raw 兜住;根治应改 repo 持久化归一字段(供真图缩略图 + 真图视觉解析)。当前解析仍为 mock(未绑真实视觉模型),绑定后重解析即真 9 维。

- [x] 产品库接真实缩略图(Pinterest 真图墙):
  - `ProductCard.imageUrl` 贯通(domain→repo query/findSimilar 从快照 payload.imageUrls[0] 取图→API→客户端卡片);Shopify CDN 图按 `?width=600` 缩放;缺图/加载失败回退占位色块 ProductThumb。
  - 卡片 `<img>` 自然比例 + 既有 CSS columns masonry = 真瀑布流;懒加载。5077 款有真图,验证渲染真实产品照。
  - **发现数据质量问题**:部分 Shopify 站返回的是**样例/demo 目录**(如 wunderpetscompany = "Creative Organics" 肥皂/洗发水样本数据),非宠物箱包;因按 lastSeenAt 倒序,污染了墙首屏。下一步需过滤非宠物品/剔除 demo 品牌。

- [x] 清库(只保留宠物+箱包):`scripts/clean-library.ts`(空跑/`--apply`):①整删纯非宠物品牌(igloocoolers 冷藏箱/dogora 靴子/wunderpetscompany 清洁剂/mock 测试)②产品级黑名单删非宠物品(肥皂/洗发/清洁剂/精油/首饰/gift card…),带 dog/cat/pet 强宠物词豁免(保住宠物香波/湿巾)。5166 → 4574,墙上全为真宠物品(项圈/牵引/窝/雨衣/旅行箱包/鱼粮鱼药/冻干)。注:petlife 是宽品类宠物分销(Hikari 鱼粮/药占多);要再收窄到特定品类需绑真实视觉模型后按 category 精筛(当前解析仍 mock,品类随机)。

- [x] 收窄到硬件(只留箱包/窝/项圈/服饰/家具/餐具/玩具等耐用品):`scripts/narrow-hardware.ts`(反向删消耗品,核心硬件词绝对豁免,只按标题+品类不看 tags,修了 `paste` 误匹配 `Pastel` 的坑)删 389;再按 vendor 清漏网的品牌型号名消耗品(Hikari 鱼粮/Oxbow/proteger 保修计划)删 80。库 4574 → 4105,墙上全为耐用宠物硬件。
  - **keyword/vendor 过滤已尽力但非完美**:品牌型号名的消耗品(CarniSticks/Bio-Gold)靠标题抓不到、靠 vendor 补;左侧品类标签仍是 mock(随机),真正精准的品类精筛需绑真实视觉模型后按图重解析。

- [x] 免费品类映射 + 收窄品类(0 token):`scripts/map-categories.ts` 用 Shopify product_type(标题兜底)映射 8 类,删人用周边 209,未映射统一「未分类」——3140 映射准/756 未分类,库 4105→3896。再按品类删 玩具/家具围栏/服饰/喂养器具 961 款,库→2935,聚焦 项圈牵引(1460)/未分类(756)/窝垫(369)/配件铭牌(256)/出行箱包(94)。品类 facet 现为真实值。风格/价格/人群/材质仍 mock,待便宜文本/视觉模型按需补。

- [x] 非 Shopify 站接入(第一批):探测 53 家平台分布;建 `WooCommerceAdapter`(type `woocommerce`,读 `/wp-json/wc/store/v1/products`,价格按 currency_minor_unit 换算,HTML 实体解码,imageUrls 入 raw)。导入 snoozerpetproducts/yellowdog-design 各 100 款(狗窝/项圈);cycledog 被 Cloudflare 403、优雅失败。`http-product-page` 补存 imageUrls(供 sitemap+JSON-LD/OG 路径的库缩略图)。`import-shopify-brands.ts` 加 `--adapter`。库 2935→3108。
  - 平台分布(53):WooCommerce 可用×3(2 成)· BigCommerce×2(仅 OG 无 JSON-LD)· Magento×2 · Wix×1 · cafe24×4(韩)· Rakuten×3(难)· shopify×2(products.json 404)· DEAD×18(日本大牌封 bot)· 自建×13。结构化 JSON 的易接站已基本吃完,其余需逐平台爬,ROI 递减。

- [x] 浏览器扩展抓取(绕过 bot/CF 封锁):真实浏览器会话抓产品回传,解决服务器抓不动的站(日本大牌/Cafe24/CF 挡的 Shopify·Woo)。
  - 服务端:`IngestProductsService`(upsert 品牌→recordSnapshot→入队解析,复用发现管线)+ `POST /api/ingest/products`(CORS + `x-ingest-token` 令牌,租户来自 INGEST_TENANT_ID/DEV);`.env` 加 INGEST_TOKEN/INGEST_TENANT_ID。
  - 扩展 `extension/`(MV3):popup 配置端点/令牌/翻页;`extract.js` 页内多策略(Shopify products.json→WooCommerce store API→当前页 JSON-LD/OG),用页面会话 fetch 绕过封锁;分块回传。README 含安装步骤。
  - 冒烟:OPTIONS 返 CORS,POST 韩文 2 款 → recorded:2、带图入库、src=extension,已清测试数据。全绿(typecheck/147 测试/lint/build,extension/ 排除出 lint)。
  - 第 4 档 DOM 列表兜底:自建站/Cafe24/日站列表页从 DOM 扒产品卡(链接+图+标题+价),按路径开头排除分类/看板/账户等非产品链接(Cafe24 详情 URL 内嵌 /category/ 段,故用 pathname 开头判断)。已在 monchouchou.co.kr(Cafe24)实测:5 真产品全带图、零噪音。

- [x] 全站翻页补全:`scripts/backfill-brands.ts`(每个 shopify/woo 品牌跟 nextCursor 抓到底,MAX_PAGES 25,复用 recordSnapshot+解析入队)。累计 15319 快照;大站补齐(pawpawdear 2748、upcountryinc 1497、blueberrypet 450…),petlife 6250 撞 25 页上限(多为鱼粮耗材、清洗后剔除)。修 Woo 适配器 images 非数组守卫(yellowdog 崩溃根因,扩展同修)。cycledog 仍 403(需扩展)。
  - 重跑清洗流水线:narrow-hardware(删 4844 消耗品)→ map-categories(映射 9395、删 434 人用周边、补全服饰关键词 shirt/dress/polo 等)→ 删 4 类 3604+35 → 删消耗 vendor 189。库 3108→(补全)16719→(清洗)**7613**,净增 +4505 硬件。品类:项圈牵引 4172/未分类 1834/窝垫 740/配件铭牌 647/出行箱包 220。全绿(typecheck/lint/build)。

- [x] 日韩关键词品类映射(0 token):`map-categories.ts` 每类加韩/日词(하네스·ハーネス→项圈,이불·패드·マット·냉감→窝垫,티셔츠·Tシャツ·ワンピース→服饰 等);`narrow-hardware.ts` 加日韩消耗词(사료·おやつ·シャンプー·猫砂)。重跑:删 23 消耗+71 服装,多归 ~440,未分类 2300→2063,库 8396→8302。bebedeco 冷感垫→窝垫 86,monchouchou/otty 服装→删。otty 262 未分类系抓到其首页资讯流(発売スタート 公告)而非商品目录,属抓错页非关键词问题。scan 日韩三站(monchouchou 35/bebedeco 156/otty 303)经浏览器 evaluate+filePath 桥+curl 入库,证明扩展流程全链路可用。

- [x] 下游向导视觉打磨(灵感→机会 一路带真图,零迁移):
  - 产品详情页:`getDetail` 带出 imageUrls → `ProductGallery`(大图+缩略图切换,CDN 缩放,失败/无图回退占位)。
  - 灵感收藏页:`InspirationSummary.imageUrl`(从收藏产品最新快照取图)→ masonry 图墙 + REFERENCE_ONLY 标,点卡进产品详情。
  - 机会创建表单:证据灵感选择改为真图缩略图网格(点选带 ✓ + 高亮环)。
  - 机会详情:`OpportunityEvidenceView` 加 imageUrl/brandName/sourceProductId(证据→灵感→产品→快照图)→ 证据渲染为带图卡片,链到原产品。
  - 本地视觉解析后台进行中(qwen3-vl:8b,监控 task);typecheck/lint 全绿。

- [x] 概念/项目/供应链打磨:概念图·3D 改图册瓦片(真图 URL 显示图,mock 占位瓦片);项目详情加粘性区块导航 + 门禁 X/8 进度徽标(门禁/定义/BOM/报价/样品/IP 跳转,scroll-mt 防遮挡);供应链页 `CatalogSection`(折叠式添加 + >6 条搜索框 + 编号/类别标签清爽卡)。全绿。
- [x] 本地视觉解析提速:qwen3-vl:8b(~17s/款,质量高但慢)→ 换 `qwen2.5vl:3b`(pull,~2-3s/款,快 7-10 倍,完整 prompt 下仍中文+品类表);改绑定即切,队列不重排;ETA 从 ~9h → ~1h。

- [x] 本地视觉解析全量完成 + 清库:2045 款经 qwen2.5vl:3b 看图解析(未分类 2064→清理前 184,填上真实 风格/材质/配色/结构/卖点);按只留 5 类规则删 玩具/喂养器具/服饰/家具围栏 1051 款、杂类(其他/宠物用品/标签…)246 归并未分类。库 → **7251 款**:项圈牵引 4663 / 窝垫 1046 / 配件铭牌 814 / 未分类 426 / 出行箱包 302。全程零 token。
- [ ] 站点覆盖:85 个源域名中,**34 家已入库**(Shopify 32 的大部分 + WooCommerce snoozer/yellowdog + 浏览器扫的 bebedeco/otty/monchouchou 等 JP/KR)。**未跑完:约 50 家**——18 个日本大牌(irisohyama/nitori/richell/oppo 等,封 bot,需扩展)、其余 Cafe24 韩站、Rakuten(3)、BigCommerce/Magento/Wix/自建(~15)。cycledog(Woo)服务器 CF 403,需扩展。dogora/igloocoolers/wunderpetscompany 已作为非宠物/demo 删除。扩展已就绪,剩余站可由用户浏览器逐站扫入。

- [x] 批量抓取任务中心(粘域名→拆任务→扩展批量抓→回写进度):
  - 数据模型 `CrawlTask`(租户×域名唯一,status pending/running/done/failed + productCount + message)+ 迁移 `add_crawl_task`。
  - API:`POST /api/crawl/tasks`(会话鉴权,从粘贴文本抽域名去重,**跳过已入库品牌 + 已有任务**,done/failed 重置 pending)· `GET`(列表)· `POST /api/crawl/next`(令牌鉴权,原子领取下一个置 running)· `PATCH /api/crawl/tasks/[id]`(令牌回写)。均带 CORS。
  - 新页 `/crawl`「批量抓取」(工作台导航):左粘贴框(兼容「美国 xxx.com」地区前缀),右任务列表实时刷新(4s 轮询)+ 状态/累计入库统计。
  - 扩展加「▶ 跑抓取任务」:循环领取任务→后台开该站页→注入 extract.js 四档抓取→分块入库→回写 done/failed→下一个;manifest 加 `tabs` 权限。
  - 三层去重:①粘贴段内(大小写/www/路径归一)②任务级(unique 约束)③产品级(brand×externalId upsert + 快照 contentHash)——重复粘/重跑不产生重复。
  - 冒烟:粘 6 行变体→3 去重域名建 1;领取/回写全通。灌入原始 85 域名 → 跳过已入库 34 + 删非宠物 3 → **48 待抓任务**待扩展跑。全绿。
  - 边缘未处理:子域名 vs 主域名不合并(仅去 www);站点重定向后品牌域名可能与任务域名出入。

## 2026-07-15 — 把「还没跑通」的桩/缺口一次性打通

背景:门禁本已全绿,但配置中心留位的 AI 能力仍写死 mock、存储签名 URL/审计页/权利 UI 未做。今天六项收口。

- [x] **存储签名 URL + 本地 MinIO 真验证**:
  - `R2Config` 支持 `R2_ENDPOINT` 覆盖端点 + `forcePathStyle`(MinIO 用),`resolveEndpoint()`;有端点时不强制 accountId。
  - `ObjectStorage.getSignedWriteUrl`(预签名上传)+ `R2ObjectStorage` 实现;`keySuffix` 经 `tenantStorageKey` 强制落本租户前缀,`..` 越界拒。
  - `POST /api/storage/upload-url`(source.manage)、`GET /api/storage/download-url`(跨租户 key 拒)——每次签发写对象访问审计。
  - compose 加 `minio` + `minio-init`(自动建桶 `pet-rnd-assets`);`.env` 本地指向 MinIO(petrnd/petrnd-secret,端口 59000/59001)。
  - 契约测试扩为「putObject→签名读回→跨租户拒 / 预签名上传直传→读回 / .. 拒」;对 MinIO **真跑通**。API 级往返实测:upload-url→PUT 200→download-url→读回一致。`tests/storage-config.test.ts`(5)+`tests/r2-object-storage.test.ts`(5,离线断言预签名)。
- [x] **2D 概念生图接真客户端(留位)**:`official-llm-client.generateImage`(openai `/images/generations`、gemini `:generateContent` inline image);`RemoteDesignAiProvider`(生成字节→`putObject` 到 `concept-image/<cv>/<providerAssetId>.png`,与 repo 推导 key 一致);`createTenantImageResolver`(绑定 image→真实,否则 mock);`ConceptImageHandler` 改 resolver 并传 prompt+conceptVersionId;worker 去 mock。`GenerationContext` 加 `prompt`/`conceptVersionId`。测试 9 例。**真出图需 image key(用户暂无)**,无绑定回退 mock。
- [x] **3D 生成接真客户端(留位)**:`three-d-client`(Tripo/Meshy 异步 建任务→轮询→取预览图/模型 URL + 连通测试);`RemoteVisual3DProvider`(轮询成功→下载预览图上传 `ai-3d-concept/<id>/`);`createTenant3DResolver`;worker 去 mock;`ai-config-service` 3D 连通测试接 `test3DConnectivity`;`ai-manager` 解禁 3D 测试按钮。测试 10 例。**真出模需 Tripo/Meshy key(用户暂无)**,回退 mock。
- [x] **审计日志查询页**:`AuditLogQuery`/`PrismaAuditQuery`(按 action/actor/entityType/时间 过滤,tenantId 强制作用域,distinctActions 供下拉);`GET /api/audit-events`(audit.read);`/audit` 页(AppShell 系统导航 + GET 表单筛选 + 表格)。实测返回真实审计流、无权限角色拦。
- [x] **来源图片权利状态 UI**:`_shared/source-image-rights.tsx`(`SourceRightsBadge`/`SourceRightsNotice`,REFERENCE_ONLY);产品详情页 gallery 角标 + 权利提示块。实测详情页 200 渲染 REFERENCE_ONLY。
- [x] **测试门禁 + `npm run verify`**:新增 `npm run verify`(prisma validate→typecheck→lint→test→domain→r2-contract);补 R2 路径负向/正向离线测试;`verify-domain` 同步 R2Config 新字段。
- [x] **抓取任务尾巴处理 + 任务板清理**:48 任务已跑过一轮(done 16/failed 31/卡 1)。浏览器实测 5 个失败站(nitori 能开但是家具巨头/wildebeest 429/muttnation 薄自建/howlpot SPA 无 DOM 产品链接/pet-fusion 域名转卖成电影节)→ 确认剩余 31 是 SPA·地域封·限流·死域名的硬尾巴,ROI 太低,按用户决定停手(库 7251 款已够用)。新增 `DELETE /api/crawl/tasks/[id]`(会话+source.manage)+ `/crawl` 每行删除按钮;删掉脏任务 pet-fusion(死域名)、cycle-dog.com(cycledog.com 已 done 568 的重复)→ 任务板 48→46。warepet 卡 running 复位 failed。

## 最近验证(2026-07-15)

- `npm run verify` 全绿:prisma validate · typecheck · lint · **test 165 例(25 文件)** · domain · r2-contract(无 env 优雅跳过)。
- `npm run build` 通过(含新路由 `/api/storage/*`、`/api/audit-events`、`/audit`)。
- R2/S3 契约测试对本地 MinIO **真跑通**(需 `R2_ENDPOINT` 等 env);API 级上传/下载签名往返实测通过。
- worker 冒烟启动无崩溃(新 resolver 接线 + createObjectStorage 初始化正常)。
- **仍需 key 才能端到端验证**:概念生图(image key)、3D 生成(Tripo/Meshy key)——代码已接真+留位,补 key 即用。48 crawl 待抓任务需浏览器扩展跑。

### 全链路实机验证(2026-07-15,真数据一条龙,API+worker+UI 三层)

起 app(3000)+worker,用真实产品快照从头走到量产门禁,逐步验证:

1. 灵感收藏(REFERENCE_ONLY)→ 机会(from 灵感,evidenceCount=1)→ 流转 DRAFT→RESEARCHING→READY_FOR_REVIEW→APPROVED→ 评分 82。
2. 概念(from APPROVED 机会,含 v1)→ 评审 DRAFT→EVALUATING→APPROVED。
3. **异步 AI**:入队概念生图 → worker 生成 **2 张** GENERATED 资产;入队 3D → worker **READY,4 角度**渲染。(无绑定回退 mock,新 image/3D resolver 去 mock 后异步流正常。)
4. 项目(from APPROVED 概念,PLANNING)→ 产品定义 v1 冻结(FROZEN)。
5. 供应链库(材料+2 供应商)→ BOM(MATERIAL 2×10×1.1 + CUSTOM 3)**total=25 成本算对** → 冻结 → 两供应商报价比较(targetCost 25,Δ −1/+5)。
6. 样品(引用冻结 def+bom+供应商)→ 生命周期 REQUESTED→IN_PRODUCTION→RECEIVED→UNDER_REVIEW→APPROVED + 评审结论。
7. IP 风险 sev3×like2=6 **YELLOW** + 放行记录。
8. 项目 PLANNING→…→READY_FOR_PRODUCTION;**量产门禁**:未签核 testsPassed/ownershipComplete 时 →PRODUCTION_READY **被拒 400**(原因「必要测试尚未通过;权属与贡献记录不完整」),签核后 →PRODUCTION_READY **放行 200**。
9. UI:13 个页面(含 机会/概念/项目 三详情页带真数据、项目详情 6 面板全填充)全部 **200 渲染**。

结论:**整条主链路真·跑通**(不只是测试/build 绿)。过程零 app bug(唯一小问题是驱动脚本取错 definition 返回 key,已修;app 对畸形 URL 正确回 308)。

## 2026-07-16 — 清空 TODO backlog(23 项全完成)

按顺序完成 TODO.md 全部 23 项遗留(增量硬化,分四批):

- **批次1 硬化/运维**:`npm audit` 4→2(esbuild/tsx 已修;剩 2 为 next 内置 postcss,降 next 才能修,暂留)· `stop-dev.bat`(停 App/worker/docker) · `scripts/diagnose-ports.bat|.ps1`(TCP 探测,对原生+docker 都准) · 去 `docs/local-development.md` 的 BOM · 清 10 个游离 *.log · 勾掉已具备项(mock provider/AI 输出仅建议/R2 经 MinIO)。
- **批次2 测试**(165→182):`source-handlers.test.ts`(discover/fetch 无 Redis 单测 + worker 侧跨租户品牌拒绝=租户重校验) · `tenant-isolation.test.ts`(tenant-guard/scope/能力,即便 OWNER 跨租户一律拒) · `crawl-route.test.ts`(路由令牌鉴权/CORS 轻量集成) · IP 阻断由既有 production-gate.test 覆盖。
- **批次3 功能**(182→195):
  - **AI 调用记录**:`AiCallLog` 模型 + 迁移 `add_ai_call_log` + `PrismaAiCallLogSink`,接入 vision/image/3d/analyze-reference(provider/model/promptVersion/cost/actor)。
  - **机密等级检查**:`confidentiality.ts`(STRICT 内容仅本地模型,外部厂商最高 CONFIDENTIAL,数据不外发);接入 3 个 AI resolver(默认 INTERNAL,门是活的)。
  - **敏感字段日志脱敏**:`redact.ts`(key/token/密码/邮箱掩码)接入 `PrismaAuditSink`,审计元数据落库前统一脱敏。
  - **ORANGE/RED 风险门禁 UI**:`gate-panel` 红色高风险横幅(RED/ORANGE 计数 + 跳转 IP 面板处置)。
  - **`ai.analyze-reference` handler**:`AnalyzeReferenceHandler`(复用 DesignAiProvider,结果落审计+AI 调用记录),已注册进 worker router。
  - **来源证据聚合模型**:`source-evidence.ts`(纯聚合)+ `PrismaSourceEvidenceRepository`(按品牌汇总产品/快照/含图/最新观察,REFERENCE_ONLY)。
- **批次4 收尾**:`npm run verify` **全绿(195 测试/32 文件)** · `npm run build` 通过 · TODO.md 23 项全勾(0 剩余)。

## 2026-07-16 — 产品成熟度优化(第一批,对标成熟产品)

按「后端已就绪→前端补齐」的价值/投入比顺序做了 5 项,每项实机验证 + 独立 commit:

1. **产品库游标分页 + 无限滚动**(dc754a3):repo.query 加 offset,`/api/products` 支持 limit/offset+hasMore,LibraryGrid 首屏 60 条、窗口滚动接近底部追加(按 id 去重)。8208 款可翻页。之前固定 120 条撞规模墙。实测滚动 60→480。
2. **附件上传 UI**(d933149):ProjectAsset 链表+迁移,`/api/projects/[id]/assets` GET/POST,AttachmentPanel 走签名 URL 直传 MinIO→登记 USER_OWNED→列表→签名下载。补齐「签名 URL 后端有、前端没接」。附带修 .env R2_ENDPOINT 编码损坏。
3. **AI 调用与成本看板**(5d34f05):PrismaAiCallLogQuery.summarize,/audit 顶部 4 卡+按能力/厂商/模型明细。附带修 worker 因坏 .env 启动崩溃。
4. **软删 + 回收站 + 撤销**(c3ba068):CrawlTask 加 deletedAt+迁移,DELETE 改软删,GET `?deleted=true` 回收站,restore 接口,UI 撤销+回收站视图。替代硬删。
5. **站内通知 + 铃铛 + 项目指派**(beb35ea):Notification 模型+迁移,sink/query,`/api/notifications`(列/未读/已读)+`/api/members`+`/api/projects/[id]/assign`。生成点:概念图完成→通知触发人、指派→通知成员。AppShell 铃铛(未读徽标+下拉,20s 轮询)+项目详情指派控件。补齐「流程走完没人知道」。

验证:每项 typecheck/lint 绿、实机端到端跑通;收尾 `npm run test` 195 例、`npm run build` 通过。
## 2026-07-16(续)— 产品成熟度优化(第二批,无需外部决策的 4 项)

1. **全局搜索命令面板 Cmd/Ctrl+K**:`/api/search` 跨产品/机会/概念/项目;CommandPalette(防抖+分组+键盘导航+快捷跳转),顶栏 SearchTrigger 触发。
2. **CSV 导出**:`_shared/csv.ts`(转义+UTF-8 BOM);`/api/products/export`(尊重筛选,上限 5000)、`/api/audit-events/export`(audit.read);库页/审计页导出按钮。PDF 走浏览器打印。
3. **卡片评论**:`Comment` 模型+迁移;`/api/comments` GET/POST(白名单 entityType);CommentThread 组件接入项目/机会/概念详情。
4. **onboarding 上手引导**:discover 页按真实数据(产品/灵感/机会/概念/项目 计数)勾进度的 5 步清单,可关闭,全完成自动隐藏。

验证:每项 typecheck/lint 绿、实机端到端跑通(搜 dog 出真实产品/CSV 导出 4995 行/评论作者名解析/引导按数据勾选);`npm run test` 195 例、`npm run build` 通过。

仍未做(更大、需决策):真语义/视觉搜索(需 embedding 模型)、趋势/热度信号(需数据源)、真实身份+成员管理 UI(需 OIDC/SSO 选型)、供应商自助报价门户。
