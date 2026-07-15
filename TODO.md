# PetR&D TODO

## 当前优先级

### P0-1 真实认证和租户上下文 ✅

- [x] 设计最小认证方案：开发环境可用，生产环境可替换（签名 cookie 会话 + dev fallback）。
- [x] 增加 session 解析层（`AuthContextResolver`），替换 dev-only `getServerAuthContext()`。
- [x] 保持 `tenantId` 只来自服务端成员关系（`MembershipDirectory`），客户端不可注入。
- [x] 为鉴权链路增加未登录、无成员、跨租户、能力不足、伪造 token 测试。
- [x] 在页面层处理未登录和无权限状态（`SignInNotice`）。

验收：

- [x] 客户端传入 `tenantId`（`petrnd_tenant` cookie）不命中成员关系即 403，不影响任何查询或写入。
- [x] `requestedTenantId` 越权访问被 `AuthContextResolver` 拒绝（单测覆盖）。
- [x] Worker 侧租户重校验测试（source-handlers.test.ts 跨租户品牌拒绝 + tenant-isolation.test.ts）。

遗留：真实登录（非 dev fallback）目前仅有 dev-only `/api/dev/login`；生产级身份提供方（OIDC/邮件魔链等）后续再接。

### P0-2 灵感收藏入口 ✅

- [x] 建立 Inspiration 仓储（`PrismaInspirationRepository`）和应用用例（`SaveInspirationFromSnapshotUseCase`）。
- [x] 支持从 `SourceProductSnapshot` 收藏为 Inspiration（事务内创建 InspirationItem + EXTERNAL_REFERENCE Asset + 关联）。
- [x] 保留外部来源引用和权利状态，默认 `REFERENCE_ONLY`（用例写死，不接受客户端传入）。
- [x] 增加 `/api/inspirations` 列表（GET）和收藏（POST）接口，写操作要求 `inspiration.write`。
- [x] 在 `/source-products` 页面每条快照增加「收藏为灵感」操作（`CollectInspirationButton`）。
- [x] 增加 `/inspirations` 列表页面。

验收：

- [x] 同一来源快照可被多次收藏，快照本身不被修改（收藏只新建 InspirationItem）。
- [x] 收藏记录带 `tenantId`，仓储按 `{ id, tenantId }` 查快照，跨租户 ID 查不到即拒绝。
- [x] 外部素材固定 `REFERENCE_ONLY`，用例层无任何入口可标记为企业自有（单测覆盖）。

### P0-3 测试和质量门禁

- [x] API route 轻量集成测试（crawl-route.test.ts:令牌鉴权/CORS/OPTIONS）。
- [x] Worker handler 无 Redis 单测（source-handlers.test.ts + 既有 concept-image/visual-3d/product-analysis）。
- [x] 跨租户隔离测试样例（tenant-isolation.test.ts）。
- [x] 增加 R2 path 负向测试（tests/r2-object-storage.test.ts）。
- [x] 增加 `npm run verify` 聚合脚本。

验收：

- [x] `npm run verify` 覆盖 test、domain、typecheck、lint、prisma validate、r2-contract。
- [x] 本地构建前可一条命令发现主要回归（npm run verify）。

## Phase 1 准备项

### 品牌来源和证据

- [x] 品牌来源管理。
- [x] 产品 URL 手动抓取入队。
- [x] sitemap 自动发现入队。
- [x] 来源产品不可变快照。
- [x] 来源证据聚合模型（source-evidence.ts + PrismaSourceEvidenceRepository：按品牌汇总产品/快照/含图/最新观察）。
- [x] 来源图片权利状态 UI（源图 REFERENCE_ONLY 角标+提示块）。

### 灵感板 ✅（标签待补）

- [x] InspirationBoard 模型仓储（`PrismaInspirationBoardRepository`）。
- [x] 灵感加入/移出灵感板（`InspirationBoardService` + `/items` POST/DELETE，加入幂等）。
- [x] 团队备注（board.note）；标签仍待补（schema 暂无 tag 字段）。
- [x] 灵感板列表页 `/inspiration-boards` 与详情页 `/inspiration-boards/[boardId]`。

### 机会和概念 ✅

- [x] Opportunity 模型仓储（`PrismaOpportunityRepository`）。
- [x] 从多个灵感生成机会草稿（`OpportunityService.createFromInspirations`，去重、逐灵感校验租户、建证据）。
- [x] Opportunity 评分字段（迁移 `add_opportunity_score`，0–100）和证据引用（OpportunityEvidence）。
- [x] 机会状态机 `DRAFT→RESEARCHING→READY_FOR_REVIEW→APPROVED/REJECTED/ON_HOLD`（`opportunity-state.ts`）。
- [x] Concept 和 ConceptVersion 基础用例（`ConceptService`：从 APPROVED 机会建概念含 v1、加版本、评审流转）。
- [x] 概念评审状态机 `DRAFT→EVALUATING→APPROVED|REJECTED→CONVERTED_TO_PROJECT`（`concept-state.ts`）。
- [x] 从 APPROVED 概念创建 DevelopmentProject（`CreateProjectFromConceptService`：冻结概念版本、概念转 CONVERTED_TO_PROJECT、项目起始 PLANNING）。
- [x] 项目状态流转（复用 `ProjectTransitionService`）：`/api/projects/[id]` PATCH + `/projects` 列表/详情页。

Phase 1 主链路已打通：灵感 → 灵感板 → 机会 → 概念 → 开发项目（全程租户隔离 + 能力 + 审计 + 状态机守卫）。

## AI 和队列

- [x] 增加 mock AI Provider（Mock Vision/Design/Visual3D，本地开发+测试兜底）。
- [x] `ai.analyze-reference` Worker handler（AnalyzeReferenceHandler，复用 DesignAiProvider，已注册）。
- [x] AI 调用记录（AiCallLog 模型+迁移+PrismaAiCallLogSink，接入 vision/image/3d/analyze-reference：provider/model/promptVersion/cost/actor）。
- [x] 机密等级检查（confidentiality.ts：STRICT 内容仅本地模型，外部最高 CONFIDENTIAL；接入 3 个 AI resolver）。
- [x] AI 输出只保存为建议（GENERATED/REFERENCE_ONLY + 「不可用于制造」标注，不自动成工程/法律结论）。

## 存储和 R2

- [x] R2/S3 兼容对象存储适配器。
- [x] 租户路径前缀校验。
- [x] R2 契约测试脚本。
- [x] 契约测试对本地 MinIO（S3 兼容）真跑通；真实 Cloudflare R2 凭证按需切换（清空 R2_ENDPOINT）。
- [x] 增加上传签名 URL API（/api/storage/upload-url）。
- [x] 增加下载签名 URL API（/api/storage/download-url）。
- [x] 增加对象访问审计（签名 URL 签发写审计）。

## 开发环境

- [x] `compose.yaml` 提供 PostgreSQL 和 Redis。
- [x] `start-dev.bat` 一键启动开发环境。
- [x] 默认避让常见端口：App `3417`、Postgres `55432`、Redis `56379`。
- [x] 增加 `stop-dev.bat`（停 App 端口进程 + worker + docker infra）。
- [x] 增加 Windows 端口占用诊断脚本（scripts/diagnose-ports.bat/.ps1，TCP 探测）。
- [x] 日志文件已在 `.gitignore`（`*.log`）覆盖范围。

## 安全和合规

- [x] 跨租户访问安全测试（tenant-isolation.test.ts:即便 OWNER 跨租户一律拒）。
- [x] 增加审计日志查询页面（/audit，audit.read）。
- [x] 敏感字段日志脱敏（redact.ts：key/token/密码/邮箱掩码，接入 PrismaAuditSink）。
- [x] IP 风险状态阻断测试（production-gate.test.ts:ORANGE/RED 开放风险拦门禁 + ip-service 风险流转）。
- [x] ORANGE/RED 风险门禁 UI 提示（gate-panel 红色高风险横幅 + 跳转 IP 面板）。

## 技术债

- [x] `npm audit` 4→2：esbuild/tsx 已修；剩 2 为 next 内置 postcss（降 next 才能修，破坏性，暂留）。
- [x] 检查 Markdown UTF-8：去除 docs/local-development.md 的 BOM，其余无 BOM（乱码为控制台 GBK 编码，非文件问题）。
- [x] 清理临时运行日志文件（删 10 个游离 *.log）。
- [x] PROGRESS.md 保持验证命令记录（每阶段「最近验证」记 verify/build/E2E）。
- [x] 补测实践已建立（本轮补 handler/隔离/路由/存储/AI resolver 单测）；后续用例继续沿用。
