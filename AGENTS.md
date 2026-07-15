# AGENTS.md — PetR&D

开始任何任务前阅读 `PRD.md`、`ARCHITECTURE.md`、`DECISIONS.md` 和 `PHASES.md`。

## 产品边界

PetR&D 是 AI 原生宠物用品产品研发与供应链协同平台。终点是确认样和生产就绪资料包。

禁止加入：电商铺货、店铺、Listing、订单、广告、ERP 库存财务、MES 车间控制。

## 技术约束

- Next.js App Router + TypeScript strict + Tailwind
- Prisma + PostgreSQL；金额必须使用 Decimal
- BullMQ + Redis；外部发现、AI、生图、导出必须走队列
- Cloudflare R2；路径必须以 `tenants/{tenantId}/` 开头
- 模块化单体 + 独立 Worker，不提前拆微服务
- AI Provider 必须可替换，不在业务代码写死模型厂商

## 安全铁律

1. 所有业务对象必须归属租户，查询必须带 tenantId。
2. tenantId 来自认证上下文，不接受客户端传入值。
3. Worker 必须重新校验租户归属。
4. 严格机密内容不得发送给未批准的外部 AI 模型。
5. 外部图片默认 `REFERENCE_ONLY`，不能自动成为企业自有素材。
6. ORANGE/RED IP 风险必须阻断对应研发门禁。

## 领域规则

- 外部来源、灵感、机会、概念、开发项目、样品是不同聚合，不得合表。
- 概念、规格、BOM、报价、样品、IP 评估必须版本化。
- 状态只能通过领域状态机流转。
- `PRODUCTION_READY` 必须通过 PRD 中全部门禁。
- AI 结论只能作为建议；法律、工程与测试结论必须人工确认。

## 目录

```text
src/
  app/
  modules/
    identity/
    intelligence/
    inspiration/
    innovation/
    design/
    product-definition/
    materials-process/
    sourcing-sampling/
    knowledge-ai/
    intellectual-property/
  domain/shared/
  infrastructure/
  workers/
  contracts/
prisma/
```

## 验收

- 每个阶段完成后对照 `PHASES.md` 验收。
- 更新 `PROGRESS.md`，记录完成项、验证命令和遗留问题。
- 外部连接器必须提供本地验证脚本或契约测试。

