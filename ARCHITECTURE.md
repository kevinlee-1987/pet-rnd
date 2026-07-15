# PetR&D Architecture v0.2

## 架构

```text
Next.js Web/API
  ├─ Identity
  ├─ Intelligence / Inspiration
  ├─ Innovation / Design / Product Definition
  ├─ Materials & Process
  ├─ Sourcing & Sampling
  ├─ Knowledge & AI
  └─ Intellectual Property
        │
        ├─ PostgreSQL / Prisma
        ├─ Redis / BullMQ → independent workers
        ├─ R2 tenant assets
        └─ AI and source adapters
```

## 依赖方向

- UI/API 调用 application service。
- application service 编排领域对象、仓储接口和领域事件。
- domain 不依赖 Next.js、Prisma、BullMQ、R2 或具体 AI SDK。
- infrastructure 实现仓储、队列、存储、外部来源和 AI Provider。
- 模块间通过公开 application API 或领域事件交互，禁止跨模块直接修改表。

## 核心聚合

- SourceProduct：外部逻辑产品；拥有不可变 Snapshot。
- InspirationBoard：组织灵感引用，不取得外部资产所有权。
- Opportunity：组合多种 Evidence，说明为什么开发。
- ProductConcept：拥有 ConceptVersion 和评审记录。
- Visual3DConcept：挂载在 ConceptVersion 下的 `AI_3D_CONCEPT` 资产，含多角度渲染与视觉材质预设；仅供观察与评审，不参与工程与制造门禁。
- DevelopmentProject：正式研发主对象，引用批准的概念版本。
- ProductDefinition：版本化规格与 Brief。
- BOM：冻结后不可修改，只能创建新版本。
- Sample：每版引用设计、产品定义和 BOM 版本。
- IPRiskCase：贯穿对象，控制打样和量产门禁。

## 非功能要求

- 多租户强隔离；对象级权限；全链路审计。
- 异步任务幂等、有限重试、可取消、可观测。
- 外部来源限流并遵守来源策略；禁止绕过明确访问限制。
- 生产数据库每日备份；资产具有生命周期和删除策略。
- 关键状态与版本记录不可变。

## 资产分类与隔离（v0.2）

系统区分三类资产，语义、存储分区与晋升规则互相独立：

| 分类 | 含义 | 存储分区 | 可否进入工程/制造门禁 |
| --- | --- | --- | --- |
| `AI_3D_CONCEPT` | AI 生成的 3D 视觉概念 | `tenants/{tenantId}/ai-3d-concept/...` | 否，强制标注不可用于制造 |
| `DESIGN_REFERENCE` | 人工整理的设计参考 | `tenants/{tenantId}/design-reference/...` | 否 |
| `ENGINEERING_FILE` | 正式工程文件（系统外产出） | `tenants/{tenantId}/engineering-file/...` | 是，仅受控挂载 |

- 三类资产不可自动互转；`AI_3D_CONCEPT`/`DESIGN_REFERENCE` 不得晋升为 `ENGINEERING_FILE`。
- 视觉材质与正式工程材料库物理分离：3D 视觉材质属于 `Visual3DConcept` 的表现层预设，不写入材料库；材料库条目也不因视觉切换而变化。
- 3D 视觉生成经 AI Provider 接口异步执行，产物为视觉资产（渲染图/可交互预览），不产出工程几何。
- 详见 `docs/3D_VISUAL_CONCEPT.md`。

