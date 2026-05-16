# AGENTS.md — UI Test Skill

> 本文件面向 AI 编码助手。如果你正在阅读本文，说明你对本项目一无所知——本文将带你快速理解项目结构、技术栈、构建方式以及开发约定。

---

## 项目概述

**ui-test-skill** 是一个基于 Playwright 的 AI 驱动 UI 测试工程助手，通过九个独立维度对 Web 页面进行全面检测与评估，输出结构化的健康报告（UI Health Report）。

- **名称**: ui-test-skill
- **版本**: 0.1.0
- **语言**: TypeScript（target: ES2020, module: CommonJS）
- **运行时**: Node.js 20+
- **主入口**: `dist/index.js`（构建后） / `src/index.ts`（源码）
- **类型定义**: `dist/index.d.ts`

### 九维度检测能力

| 维度 | 源码位置 | 说明 |
|------|----------|------|
| click-observation | `src/capabilities/interaction/` | 点击行为与响应状态捕获 |
| visual-regression | `src/capabilities/layout/visual-regression.ts` | 像素级截图差异对比 |
| accessibility-audit | `src/capabilities/accessibility/a11y-audit.ts` | 基于 axe-core 的 WCAG 合规检测 |
| performance-profiling | `src/capabilities/performance/web-vitals.ts` | 页面加载与运行时性能指标 |
| layout-validation | `src/capabilities/layout/check-layout.ts` | DOM 结构与 CSS 布局一致性 |
| cross-browser-testing | `src/capabilities/cross-platform/cross-browser.ts` | 多浏览器渲染一致性 |
| interaction-flow | `src/capabilities/interaction/user-journey.ts` | 用户操作路径与状态流转 |
| responsive-check | `src/capabilities/cross-platform/cross-viewport.ts` | 多视口布局适配性 |
| element-state-inspection | `src/capabilities/interaction/pre-click-check.ts` | 组件可见性、可交互性及状态断言 |

### 测试模式

由 `skill.yaml` 定义，引擎根据模式自动编排维度：

- **quick**: 3 个核心维度（click-observation, layout-validation, element-state-inspection）—— CI 快速门禁
- **standard**: 5 个主要维度 —— 日常开发验证
- **deep**: 全部 9 维度 —— 发布前质量门禁
- **exploratory**: 侧重交互与响应式发现 —— 探索性测试

---

## 技术栈

### 核心依赖

| 包 | 用途 |
|----|------|
| `playwright` ^1.40.0 | 浏览器自动化（Chromium / WebKit / Firefox） |
| `axe-core` ^4.8.0 | 无障碍规则引擎 |
| `pixelmatch` ^5.3.0 + `pngjs` ^7.0.0 | 像素级视觉差异对比 |
| `ajv` ^8.12.0 | JSON Schema 校验 |
| `js-yaml` ^4.1.0 | YAML 配置解析 |
| `uuid` ^9.0.0 | 报告/缺陷/动作 ID 生成 |

### 开发依赖

| 包 | 用途 |
|----|------|
| `typescript` ^5.3.0 | 类型系统 |
| `jest` ^29.7.0 + `ts-jest` ^29.1.0 + `@types/jest` | 单元测试 |
| `@types/node` ^20.0.0 | Node.js 类型定义 |

---

## 目录结构与模块划分

```
src/
├── ai/                    # AI 增强模块
│   ├── decision-matrix.ts       # AI 决策矩阵，用于降级时选择替代策略
│   ├── omni-parser.ts           # 通用意图/语义解析器
│   └── visual-analyzer.ts       # AI 辅助视觉分析（判断差异是否有效）
├── capabilities/          # 九大维度能力实现
│   ├── index.ts                 # Barrel 导出（公共 API 边界）
│   ├── accessibility/           # 无障碍审计
│   ├── cross-platform/          # 跨浏览器 + 跨视口
│   ├── interaction/             # 点击观测、幂等性、持久性、用户旅程
│   ├── layout/                  # 布局校验、视觉回归、控制台错误、响应式图片
│   └── performance/           # Web Vitals、弱网模拟
├── config/                # 运行时配置与约束
│   ├── constraints.ts           # 业务约束常量
│   ├── exploration-limits.ts    # 探索深度/时间限制
│   └── timeout.ts               # 超时配置
├── core/                  # 核心引擎与资源管理
│   ├── engine.ts                # UITestEngine —— 中央编排器
│   ├── browser-manager.ts       # Playwright Browser/Context/Page 生命周期
│   ├── page-manager.ts          # 单页封装（截图、DOM 快照、稳定性等待）
│   └── state-manager.ts         # 凭证管理与状态注入
├── degradation/           # 降级检测与处理
│   ├── detector.ts              # 检测运行期降级信号
│   └── handler.ts               # 降级响应策略
├── error/                 # 错误处理体系
│   ├── codes.ts                 # ErrorCode → message/category/description/recoveryHint 映射
│   ├── propagation.ts           # 错误传播规则（terminate / mark_and_continue / log_only）
│   └── recovery.ts              # 按错误码执行恢复策略（重试、滚动、等待、规则引擎回退）
├── report/                # 报告生成体系
│   ├── defect-mappers.ts        # 原始能力结果 → Defect[] 统一映射
│   ├── defect-analyzer.ts       # 基于关键词规则的根因分析与解决方案推荐
│   ├── actions.ts               # 缺陷 → Action（auto_fixable / needs_human）
│   ├── health-report.ts         # 综合健康评分计算（100 分制）
│   ├── generator.ts             # ReportGenerator —— JSON / Markdown / 静态 HTML
│   ├── html-report.ts           # HTML 报告便捷包装
│   ├── interactive-html-report.ts  # 单文件交互式 HTML 报告（主题切换、筛选、对比滑块）
│   └── summary.ts               # 摘要报告包装
├── security/              # 安全与隐私
│   ├── credential-manager.ts    # 凭证隔离与泄露检测
│   ├── mask-regions.ts          # 截图敏感区域遮罩
│   └── permission-check.ts      # 权限校验
├── selector/              # 选择器引擎与自愈
│   ├── engine.ts                # SelectorEngine —— 解析多种选择器语法
│   ├── healer.ts                # 选择器失效时生成候选替代方案
│   ├── intent-keeper.ts         # 保留原始测试意图
│   └── dom-snapshot.ts          # DOM 快照序列化（深度限制 15 层）
├── self-test/             # 运行时自检测试框架
│   ├── runner.ts                # SelfTestRunner —— 非 Jest 的运行时断言 harness
│   └── suites/                  # selector / layout-diff / performance / ai-fallback / healing / concurrency / report-schema
├── telemetry/             # 遥测与监控
│   ├── memory-monitor.ts        # 内存峰值追踪
│   └── metrics.ts               # 指标聚合
└── types/                 # 类型定义（项目的契约层）
    ├── index.ts                 # Barrel 导出所有公共类型
    ├── capability-results.ts    # 各能力结果联合类型
    ├── click-effect.ts          # 点击效应多维模型（pre/post/error/expectation/side-effect）
    ├── config.ts                # SkillConfig / TimeoutConfig / AuthConfig 等
    ├── error.ts                 # ErrorCode / ErrorCategory / UITestError
    ├── healing.ts               # HealingConstraints / Intent / BusinessContext
    ├── report.ts                # Defect / Action / UIHealthReport / Telemetry
    └── selector.ts              # SelectorType / ElementInfo / SelectorCandidate
```

### 其他关键目录

| 目录 | 说明 |
|------|------|
| `dist/` | `tsc` 编译输出（CommonJS + `.d.ts` + sourcemap） |
| `schemas/` | JSON Schema（Draft-07）：`ui-health-report.json`, `click-effect-report.json`, `idempotency-report.json`, `persistence-report.json`, `healing-constraints.json`, `intent.json` |
| `ci/github-actions/` | GitHub Actions 工作流（PR 触发 + 健康评分门禁 + PR 评论） |
| `ci/gitlab-ci/` | GitLab CI 管道（JUnit 报告 + 覆盖率 + HTML 报告产物） |
| `docs/` | （当前为空）项目文档 |
| `scripts/` | `self-test.sh`（自测脚本）、`cleanup_test_data.sh`（清理脚本） |
| `test-output*/` | 各次测试运行的输出目录（截图、报告、差异图） |
| `templates/` | `pr-comment.md`（PR 评论模板）、`ui-test-env.yaml`（环境配置模板） |

---

## 构建与运行

### 可用命令

```bash
# 编译 TypeScript → dist/
npm run build

# 运行 Jest 单元测试（带覆盖率）
npm run test

# 运行自检测试（非 Jest 的运行时 harness）
npm run self-test

# 类型检查（不输出文件）
npm run lint
```

### 构建流程

1. `tsc` 读取 `tsconfig.json`
2. `src/` → `dist/`（CommonJS）
3. 同时生成 `.d.ts` 声明文件、`.d.ts.map`、`.js.map`
4. `dist/index.js` 为包入口

### 使用方式（程序化）

```typescript
import { createSkill, UITestEngine } from 'ui-test-skill';

const engine = await createSkill({
  baseUrl: 'https://example.com',
  browserType: 'chromium',
  screenshotDir: './screenshots',
});

await engine.runTest('full');
const report = await engine.generateReport();
await engine.shutdown();
```

---

## 代码风格与开发约定

### 类型驱动设计

- **一切以类型契约优先**：`src/types/` 是项目的核心边界。新增能力时，先定义结果类型，再实现能力函数，最后补充 mapper。
- 广泛使用 `type` 导出（`export type { ... }`），避免值层面的循环依赖。
- `CapabilityResultMap` 作为引擎内部的结果聚合容器，键为维度名，值为各能力定义的结果联合类型。

### Barrel 导出模式

- `src/capabilities/index.ts` 和 `src/types/index.ts` 作为模块的公共 API 边界。
- 新能力实现后，必须在对应层的 `index.ts` 中显式导出。

### 错误处理体系

1. **错误码枚举化**：所有可恢复/不可恢复错误均通过 `ErrorCode` 枚举定义（见 `src/types/error.ts`）。
2. **结构化错误信息**：`src/error/codes.ts` 为每个错误码绑定 `message` / `category`（BLOCKING / NON_BLOCKING / WARNING）/ `description` / `recoveryHint`。
3. **恢复策略**：`src/error/recovery.ts` 按错误码配置策略（重试次数、延迟、降级行为）。
4. **引擎降级**：`UITestEngine` 维护 `degradationLevel`（数值），当 AI 不可用或选择器失效时递增，触发降级路径。

### 能力模块编写规范

每个能力模块应满足以下契约：

- **输入**: 接收 `playwright.Page`（或 `PageManager` 包装后的页面对象）。
- **输出**: 返回严格类型的结果对象（必须在 `src/types/capability-results.ts` 或独立类型文件中定义）。
- **异常**: 内部捕获所有异常，转换为带 `ErrorCode` 的结构化结果，决不裸抛。
- **无副作用**: 能力函数不应修改全局状态；页面状态变更应通过 `PageManager` 代理。

### 常量与配置分离

- 业务常量（如并发限制、探索深度）放在 `src/config/`。
- 超时配置统一通过 `TimeoutConfig` 接口注入，避免硬编码 `setTimeout`。

---

## 测试策略

### 两层测试体系

1. **Jest 单元测试**
   - 配置: `jest.config.js`（`ts-jest` preset，`testEnvironment: node`）
   - 匹配: `**/src/**/*.test.ts`
   - 覆盖率收集: `src/**/*.ts`，排除 `*.test.ts` 与 `index.ts`
   - 覆盖率报告: `text`, `lcov`, `clover` → `coverage/` 目录

2. **Self-Test 运行时自检测试**
   - 入口: `src/self-test/runner.ts`
   - **不是 Jest 测试**：通过 `SelfTestRunner.runSuite()` 顺序执行断言。
   - 覆盖领域:
     - 选择器引擎解析正确性
     - 布局差异阈值行为与假阳性抑制
     - Web Vitals 指标数值类型校验
     - AI 降级回退触发
     - 选择器自愈候选生成
     - JSON Schema 合规性（ ajv 校验）
     - 并发隔离（10 并行任务 × 100 次递增）
   - CI 中通过 `npm run self-test` 触发。

### 新增测试的约定

- 单元测试文件命名: `{module}.test.ts`，与源码同目录或就近放置。
- 自检测试新增 suite: 在 `src/self-test/suites/` 创建 `.test.ts` 文件，并注册到 `SelfTestRunner` 的 suite 映射中。
- 所有能力结果类型变更后，必须同步更新对应的 JSON Schema（`schemas/`）并跑通 `report-schema` 自检测试。

---

## CI/CD 与部署

### GitHub Actions (`ci/github-actions/ui-test.yml`)

- **触发**: `pull_request`（open / synchronize / reopen）+ `workflow_dispatch`（可选 `smoke` / `full` suite）
- **运行环境**: `ubuntu-latest`, Node.js 20
- **步骤**:
  1. 检出 → `npm ci` → `npx playwright install --with-deps chromium`
  2. `npm run self-test -- --suite $SUITE`
  3. 解析 `test-output/ui_health_report.json`，计算 health score 与状态
  4. 上传产物: traces（失败时，30 天保留）、screenshots（始终，10 天）、完整 report（始终）
  5. **PR 评论**: 自动发布 health score、severity 统计、auto-fixable / needs-human 计数
  6. **门禁**: `status === 'ERROR'` 时 `exit 1`，阻断合并

### GitLab CI (`ci/gitlab-ci/ui-test.yml`)

- **镜像**: `node:20-slim` + Playwright 系统依赖
- **阶段**: `test` → `report`
- `ui-test` job: `npm run build` + `jest --ci`（JUnit reporter），产物 `coverage/`、`test-results/`
- `ui-report` job: `npm run self-test` 后内联 Node.js 脚本生成 `ui-health-report.html`，作为 artifact 上传

---

## 安全与隐私

1. **凭证隔离**: `StateManager` 为每个测试实例生成独立 `dataPrefix`，避免存储冲突。
2. **凭证泄露检测**: `StateManager.hasCredentialLeakage()` 检查页面内容是否意外暴露敏感信息。
3. **截图脱敏**: `security/mask-regions.ts` 支持对敏感区域（如密码输入框）进行遮罩处理。
4. **权限校验**: `security/permission-check.ts` 在访问受限资源前进行权限断言。
5. **AI 边界**: AI 模块（`ai/`）为可选增强；当 AI 不可用时，系统降级至规则引擎，避免外部依赖单点故障。

---

## 报告体系详解

引擎运行结束后，通过 `ReportGenerator` 输出三种格式：

1. **JSON** (`ui_health_report.json`): 机器可读，包含完整 defects、actions、telemetry、degradation_level。
2. **Markdown** (`test-report.md`): 中文报告，含执行摘要、缺陷表格、按页面汇总、severity emoji 徽章。
3. **HTML** (`test-report.html` / `ui_health_report_basic.html`): 渐变样式静态页面。
4. **交互式 HTML** (`ui_health_report.html`):
   - 暗黑/亮色主题切换
   - severity / type / sub-type 下拉筛选
   - before/after 差异对比滑块 + 标注标记
   - 截图画廊（点击放大，Esc 关闭）
   - Action 卡片（置信度条、修复描述、auto-fixable 徽章）
   - 零外部依赖（除内联 CSS/JS）

### 健康评分算法

- 初始分 `100`
- 按缺陷 severity 扣分: critical(-25), high(-15), medium(-5), low(-1)
- 钳制在 `[0, 100]`
- 状态映射: `≥80` → OK, `≥50` → WARNING, `<50` → ERROR

---

## 关键架构模式

1. **引擎编排模式**: `UITestEngine` 是唯一的中央编排者，按 `TestScope` 分发到私有方法（`runLayoutTests`, `runInteractionTests` 等），结果写入 `CapabilityResultMap`。
2. **能力即函数**: 每个能力是一个独立异步函数或类，输入 `Page`，输出类型化结果，通过 barrel 文件聚合。
3. **Mapper → Analyzer → Generator 流水线**:
   - `defect-mappers.ts`: 原始能力结果 → 统一缺陷模型
   - `defect-analyzer.ts`: 缺陷关键词匹配 → 根因 + 解决方案
   - `actions.ts`: 缺陷 → 可执行动作（自动/人工）
   - `generator.ts`: 组装为最终报告
4. **状态机 + 降级**: 引擎内部维护 `degradationLevel`，当选择器失效、AI 不可用、元素被遮挡等情况发生时递增，触发降级路径而非直接失败。
5. **遥测内嵌**: 每个阶段（初始化、各 scope 测试）均记录耗时；AI 调用次数、选择器统计、内存峰值均嵌入最终报告的 `telemetry` 字段。

---

## 修改前必读

- **修改 `src/types/` 时**: 同时更新 `schemas/` 下对应 JSON Schema，并跑通 `npm run self-test` 中的 `report-schema` suite。
- **新增能力维度时**:
  1. 在 `src/types/capability-results.ts` 中定义结果类型；
  2. 在 `src/capabilities/{domain}/` 实现能力；
  3. 在 `src/capabilities/index.ts` 导出；
  4. 在 `src/report/defect-mappers.ts` 补充映射逻辑；
  5. 在 `src/core/engine.ts` 的对应 `run*Tests()` 方法中调用；
  6. 如需新增模式，修改 `skill.yaml` 与引擎的 `TestScope` 类型。
- **修改报告模板时**: `templates/pr-comment.md` 与 `src/report/generator.ts` 中的 Markdown 生成逻辑需保持一致。
- **CI 产物路径**: 所有报告默认输出到 `test-output/`，CI 脚本硬编码了此路径，修改输出目录需同步更新 `ci/` 下的工作流文件。
