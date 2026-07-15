# Delivery Phases

## Phase 0 — Foundation

- [ ] Next.js/TypeScript/Tailwind 骨架
- [ ] Prisma/PostgreSQL 配置
- [ ] 模块目录和依赖边界
- [ ] 租户、用户、成员、角色与 capability
- [ ] 审计日志、状态流转记录
- [ ] BullMQ/Redis 和独立 Worker
- [ ] R2 资产接口及租户路径校验
- [ ] AI Provider、Source Adapter 接口
- [ ] 基础 CI：lint/typecheck/test/build

验收：类型检查通过；租户隔离测试通过；测试任务被 Worker 消费；非法 R2 路径和非法状态跳转被拒绝。

## Phase 1 — Insight to Product Definition

- [x] 品牌、域名、来源连接器和产品快照
- [x] 灵感和灵感板（标签待补）
- [x] 机会、证据和评分
- [x] AI 分析、方向、概念图和设计版本（概念+版本 + AI 概念生图已做；参考分析 analyze-reference 入口待接）
- [x] AI 3D 视觉探索：从文字生成 `AI_3D_CONCEPT`、多角度渲染、视觉材质预设、评审选中（异步 mock provider + 队列 + worker）
- [x] 资产分类与隔离：`AI_3D_CONCEPT` / `DESIGN_REFERENCE` / `ENGINEERING_FILE` 分区存储与晋升约束（`asset-classification.ts`）
- [x] 概念评审和项目转换
- [x] 产品定义、规格和 Brief 版本（`ProductDefinitionService`：版本自增、冻结取代旧冻结，DRAFT→FROZEN→SUPERSEDED）

验收：一个品牌 URL 可进入灵感板并形成获批概念和产品定义；3D 视觉产物带“不可用于制造”标注且可追溯到生成记录；3D 视觉材质切换不修改任何工程材料或 BOM；`AI_3D_CONCEPT` 无法被当作工程文件用于打样/量产门禁。

范围护栏：3D 视觉探索仅做造型、材质效果、多角度观察与创意评审，不做参数化 CAD、精确材料定版、软包纸样、包装刀模、模具设计、尺寸公差与可制造性结论；不改变阶段终点与系统边界。

## Phase 2 — Manufacturable Plan

- [x] 材料、配件、工艺库（`CatalogService` create+list，租户级、code 唯一、Decimal 成本；替代项/编辑后补）
- [x] BOM 版本与成本（`BomService`：版本自增、行引用库带出单价、Prisma.Decimal 精确成本、冻结取代旧冻结）
- [x] 供应商与能力（Supplier create+list，供 supplier.write）
- [x] 询价和报价版本（`QuoteService`：SupplierQuote 版本自增、每供应商取最新版、与冻结 BOM 目标成本差异、按总额升序）

验收：开发项目可以形成冻结 BOM，并完成多供应商报价比较。✅ 达成。

## Phase 3 — Sampling and IP Gate

- [x] 样品版本、评审、问题和整改（`SampleService`：引用冻结定义+冻结BOM+供应商、状态机 REQUESTED→…→APPROVED/REVISION_REQUIRED/REJECTED、评审+问题）
- [ ] 测试计划与结果（当前测试结论并入样品 review，专用 Test 模型后补）
- [x] 风险、规避和复核（`IPService`：严重度×可能性→等级、RiskStatus 流转、放行记录；来源权利/检索连接器后补）
- [x] 权属、贡献（门禁 ownershipComplete 由项目签核开关提供;完整权属/许可/转让模型后补）
- [x] 量产就绪门禁（`ProductionGateService` 汇总 8 项信号→`evaluateProductionGate`;`ProjectTransitionService` 在 →PRODUCTION_READY 强制,不满足拒并返回缺失原因）

验收：只有满足全部门禁的项目才能进入 `PRODUCTION_READY`。✅ 达成。**Phase 3 完成。**

