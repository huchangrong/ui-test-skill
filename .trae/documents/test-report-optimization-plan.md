# 测试报告生成功能优化计划

## 一、现状分析

### 1.1 现有报告生成链路
- **数据入口**：`src/core/engine.ts` (UITestEngine) → 各 capability 模块（click-observer、visual-regression、console-errors 等）
- **缺陷聚合**：`src/report/health-report.ts` → 将原始缺陷聚合为 `UIHealthReport`
- **修复建议**：`src/report/actions.ts` → 根据缺陷类型和严重级别生成简单修复建议
- **报告输出**：`src/report/generator.ts` → 输出 `summary.md` + `ui_health_report.json`
- **HTML 报告**：`src/report/html-report.ts`（静态）+ `src/report/interactive-html-report.ts`（交互式）

### 1.2 当前核心问题

| 缺失内容 | 当前状态 | 期望状态 |
|---------|---------|---------|
| **问题描述** | `Defect.description` 是简单字符串，`test_case` 和 `execution` 字段已定义但映射器未填充 | 映射器统一填充 `test_case`（测试用例名称）和 `execution`（执行结果状态）字段 |
| **问题定位** | `DefectLocation` 已定义结构化字段（`file_path`、`line`、`selector` 等），但部分映射器未充分填充 | 所有映射器统一填充 `file_path`、`line`、`column`、`function_name`、`module_name` |
| **上下文环境** | `DefectContext` 已定义 `comparison`（`expected`/`actual`）和 `input_parameters`，但 `Environment` 仅 name/browser/viewport | 扩展 `Environment` 增加 `viewport_width`、`viewport_height`、`user_agent`、`headless` 等；`DefectContext` 补充 `stack_trace`、`browser_logs`、`screenshot_refs` |
| **原因分析与建议** | `Defect.analysis` 和 `Defect.solution` 字段已定义但**映射器完全未填充**；`actions.ts` 的 `DEFECT_CONFIDENCE` 和 `DEFECT_FIX_SUGGESTIONS` 仅为 `Action` 服务，未回馈给 `Defect` | 映射器基于 `DEFECT_CONFIDENCE`/`DEFECT_FIX_SUGGESTIONS` 填充 `Defect.analysis` 和 `Defect.solution` |
| **文本报告** | `test-report.md` 以表格为主，缺少按缺陷维度展开的结构化文字描述 | Markdown + HTML 均包含结构化的文字描述段落 |
| **缺陷收集** | `defect-mappers.ts` 已承担核心映射职责，但 `engine.ts` 中两个 `catch` 块静默吞异常；`analysis`/`solution` 字段无人填充 | 所有异常被捕获并通过 `defect-mappers.ts` 转化为结构化 Defect；映射器填充 `analysis` 和 `solution` |
| **Schema 与类型脱节** | `schemas/ui-health-report.json` 中 `location`/`evidence` 仍为 `string`，缺少 `analysis`/`solution`/`context`/`pages` 等字段 | JSON Schema 与 TypeScript 类型完全一致 |

### 1.3 当前 `Defect` 结构（部分字段已有但未填充）
```typescript
interface Defect {
  id: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  type: string;
  sub_type?: string;
  description: string;
  test_case?: TestCaseInfo;       // ← 已定义，映射器未填充
  execution?: ExecutionResult;   // ← 已定义，映射器未填充
  analysis?: DefectAnalysis;      // ← 已定义，映射器未填充 ⚠️
  solution?: DefectSolution;      // ← 已定义，映射器未填充 ⚠️
  location?: DefectLocation;      // ← 已是结构化对象（含 file_path/line/column/function_name/selector/dom_path/url）
  evidence?: DefectEvidence;     // ← 已是结构化对象（含 screenshot_before/after/diff_image/dom_snippet/raw_data）
  context?: DefectContext;        // ← 已是结构化对象（含 environment/input_parameters/comparison/source_capability）
  ai_assisted?: boolean;
}
```

---

## 二、优化目标

优化后的测试报告应同时支持图片、JSON 数据和结构化文本描述，确保以下 4 个维度得到覆盖：

1. **清晰的问题描述** — 测试用例名称、执行结果、错误类型
2. **详细的问题定位** — 出错代码文件路径、具体行号、相关函数/方法名称
3. **错误上下文环境** — 测试环境配置、输入参数、预期结果 vs 实际结果
4. **原因分析与建议** — 可能的问题原因分析、初步解决方案建议

---

## 三、实施步骤

### 步骤 1：补充现有数据模型字段（TypeScript 类型 + JSON Schema）

**目标**：在已有的结构化类型基础上补充缺失字段，使 `Defect` 的 `analysis`/`solution`/`context` 等字段可用于映射器填充，并扩展 `Environment` 信息。

> **注意**：`DefectLocation`、`DefectContext`、`DefectAnalysis`、`DefectEvidence`、`DefectSolution`、`TestCaseInfo`、`ExecutionResult` 等子结构**已在 `src/types/report.ts` 中定义**，无需新建。本步骤仅做字段补充和 `Environment` 扩展。

**涉及文件**：
- `src/types/report.ts` — 补充已有类型的缺失字段
- `schemas/ui-health-report.json` — **紧急修复**：与 TypeScript 类型完全同步（当前 Schema 严重过时）

**具体变更**：
1. 补充 `DefectContext` 字段：新增 `stack_trace?: string`、`browser_logs?: string[]`、`screenshot_refs?: string[]`、`test_step?: string`
2. 补充 `DefectAnalysis` 字段：新增 `references?: string[]`（注意：`solution_suggestions` 不应放在 `DefectAnalysis` 中，应使用已有的 `DefectSolution` 接口）
3. 补充 `DefectLocation` 字段：新增 `module_name?: string`
4. 扩展 `Environment`：新增 `viewport_width?: number`、`viewport_height?: number`、`user_agent?: string`、`headless?: boolean`、`timeout?: number`、`browser_version?: string`、`network_boundary_authorized?: boolean`
5. 扩展 `UIHealthReport`：评估 `test_cases` 字段与已有 `pages?: PageTestResult[]` 的关系，避免冗余；如有必要新增 `screenshots` 截图引用映射
6. **紧急修复 JSON Schema**（`schemas/ui-health-report.json`）：
   - 将 `defects.items.properties.location` 从 `string` 改为 `$ref: "#/definitions/DefectLocation"`
   - 将 `defects.items.properties.evidence` 从 `string` 改为 `$ref: "#/definitions/DefectEvidence"`
   - 新增 `DefectLocation`、`DefectEvidence`、`DefectContext`、`DefectAnalysis`、`DefectSolution`、`TestCaseInfo`、`ExecutionResult` 定义
   - 新增 `pages`、`summary`、`degradation_level` 等缺失的顶层属性
   - 修复 `additionalProperties: false` 导致合法字段验证失败的问题

**验收标准**：
- TypeScript 编译通过（`npm run lint` 无错误）
- JSON Schema 与 TypeScript 类型保持一致（`ajv` 校验通过）
- 所有已有映射器生成的 Defect 对象通过新 Schema 校验

---

### 步骤 2：增强缺陷映射器，填充 analysis 和 solution 字段

**目标**：扩展现有 `src/report/defect-mappers.ts`，让各映射器填充 `Defect.analysis` 和 `Defect.solution` 字段，并新增 `createDefectFromError` 工具函数处理引擎中被 catch 的异常。

> **注意**：当前 `defect-mappers.ts` 已包含 8 个映射函数，均填充 `location`、`context`、`evidence`，但**无人填充 `analysis` 和 `solution`**。不应新建平行模块，而应在此文件中扩展。

**核心变更**：
1. **新增 `createDefectFromError(error, context)` 工具函数**：将引擎中 catch 的异常转化为 `Defect`
   - 从 `Error.stack` 解析 `file_path`、`line`、`column`、`function_name`
   - 从 `UITestError.context` 提取输入参数和上下文（如该错误是 `UITestError`）
   - 根据 `ErrorCode`（如有）从 `DEFECT_CONFIDENCE` 和 `DEFECT_FIX_SUGGESTIONS`（来自 `actions.ts`）匹配 `description`、`confidence` 和修复建议
   - 注意：**不存在 `ERROR_DEFINITIONS` 常量**，应引用 `src/report/actions.ts` 中的 `DEFECT_CONFIDENCE` 和 `DEFECT_FIX_SUGGESTIONS`
2. **新增 `generateAnalysis(defect)` 辅助函数**：基于 `DEFECT_CONFIDENCE` 和 `DEFECT_FIX_SUGGESTIONS` 为映射器生成的 Defect 补充 `analysis` 和 `solution`
   - 根据 `defect.type` 和 `defect.sub_type` 查找 `DEFECT_CONFIDENCE` 获取 `confidence`
   - 根据 `defect.severity`、`defect.type` 和 `defect.sub_type` 查找 `DEFECT_FIX_SUGGESTIONS` 获取修复建议
   - 生成 `DefectAnalysis`（`possible_causes`、`root_cause`、`confidence`）和 `DefectSolution`（`description`、`steps`、`difficulty`）
3. **扩展现有映射器**：在每个映射器末尾调用 `generateAnalysis` 填充 `analysis` 和 `solution` 字段
   - `mapVisualRegressionToDefects` — 为视觉回归缺陷生成分析和建议
   - `mapClickEffectToDefects` — 为交互异常（NO_RESPONSE、ERROR 等）生成分析和建议
   - `mapConsoleErrorsToDefects` — 为控制台错误生成分析和建议
   - 其他映射器同理
4. **新增 `enrichDefects(rawDefects, telemetry, environment)`**：批量增强现有缺陷
   - 为已有的简单缺陷补上缺失的 `analysis` 和 `solution` 字段

**涉及文件**：
- 修改 `src/report/defect-mappers.ts` — 新增 `createDefectFromError`、`generateAnalysis`、`enrichDefects`，扩展现有映射器
- 新建 `src/report/__tests__/defect-mappers.test.ts`（单元测试）

**验收标准**：
- 单元测试覆盖所有新增和修改的函数，至少 85% 覆盖率
- `npm run lint` 无错误
- 能够正确处理 `BaselineMissingError`、`pageerror`、控制台错误、视觉回归差异等多种错误来源
- 所有映射器生成的 Defect 均包含 `analysis` 和 `solution` 字段

---

### 步骤 3：增强 Markdown 报告输出（generator.ts）

**目标**：将 `test-report.md` 从以表格为主的报告升级为包含结构化文字描述的分析报告。

> **注意**：`src/report/summary.ts` 仅是薄封装层（硬编码 `./output` 路径并重新导出 `ReportGenerator` 方法），核心 Markdown 生成逻辑在 `src/report/generator.ts` 的 `generateMarkdown()`、`generateAnalysisReport()` 和 `generateSolutionReport()` 中。本步骤应修改 `generator.ts`。

**具体变更**：
1. **修改 `generateMarkdown()` 方法**：在现有表格基础上，为每个缺陷增加 4 维度详细描述区块
   - 标题：`### 🔴 [CRITICAL] 测试用例：{test_case_name} — {type}`
   - 问题描述段落：详细描述问题的表现和触发条件（来自 `Defect.description` + `Defect.context.comparison`）
   - 问题定位区块：代码文件路径、行号、函数名（来自 `DefectLocation`，表格形式）
   - 上下文环境区块：输入参数、预期结果 vs 实际结果（来自 `DefectContext.comparison`，对比表格）
   - 原因分析与建议区块：`#### 可能原因`（来自 `DefectAnalysis.possible_causes`）、`#### 解决方案建议`（来自 `DefectSolution.steps`）
2. **修改 `generateHTML()` 方法**：将环境配置以结构化表格输出，包含所有新增字段
3. **新增 `generateTestCasesSection(testCases)`**：按页面/测试用例分组输出执行结果
4. **保留原有表格**：在报告末尾保留简洁的 Defects 总览表格，便于快速浏览
5. **修改 `generateExecutiveSummary()`**：在报告开头增加执行摘要，总结：总测试数、通过/失败数、最严重缺陷、总体修复建议方向
6. **同步修改 `summary.ts`**：移除硬编码的 `./output` 路径，改为接受 `outputDir` 参数

**涉及文件**：
- `src/report/generator.ts` — 核心 Markdown/HTML 生成逻辑
- `src/report/summary.ts` — 修复硬编码路径问题

**验收标准**：
- 生成的 Markdown 报告包含所有 4 个关键维度内容
- 当 `DefectContext` 和 `DefectAnalysis` 字段缺失时，优雅降级（不输出空区块）
- `npm run lint` 无错误

---

### 步骤 4：增强报告输出格式（generator.ts）

**目标**：在现有报告格式基础上，新增结构化文本报告输出，确保同时支持 4 种格式。

> **注意**：当前 `generateAll()` 已输出 `test-report.json`、`test-report.md`、`test-report.html`，加上 `interactive-html-report.ts` 输出的 `ui_health_report.html`，共 4 种文件。不存在 `summary.md` 或 `ui_health_report.json`。

**具体变更**：
1. **`generateAll()` 方法新增输出**：
   - `detailed_report_path: string` — 输出 `detailed_report.md`（步骤 3 的增强版 Markdown）
   - `text_report_path: string` — 输出 `test_report.txt`（纯文本简化版，适合 CI 日志输出）
   - 保留原有 `test-report.json`、`test-report.md`、`test-report.html` 三种输出
2. **新增 `generateTextReport(report)` 函数**：生成纯文本版报告，包含：
   - 简洁的 ASCII 风格分隔线
   - 每个缺陷的 4 维度信息以段落形式呈现
   - 适合直接粘贴到 Issue/PR 评论中

**涉及文件**：
- `src/report/generator.ts`

**验收标准**：
- `generateAll()` 返回包含所有 6 个路径的对象（json、md、html、interactive_html、detailed_md、text）
- `detailed_report.md` 和 `test_report.txt` 均正确生成
- 文件不存在时自动创建目录
- `npm run lint` 无错误

---

### 步骤 5：增强静态 HTML 报告（html-report.ts）

**目标**：在静态 HTML 中为每个缺陷增加完整的文字描述面板。

**具体变更**：
1. **缺陷表格扩展**：
   - 将 `Description` 列扩展为多行内容，包含 `test_case_name`、`description` 和 `root_cause` 摘要
   - 新增 `Context` 列（可折叠），包含预期/实际结果对比
   - 新增 `Analysis` 列（可折叠），包含 `possible_reasons` 和 `solution_suggestions`
2. **新增缺陷详情弹窗/面板**：
   - 点击缺陷行展开详情面板（使用 CSS `details/summary` 或 JS toggle）
   - 面板内包含 4 个 Tab：描述 / 定位 / 上下文 / 分析
3. **环境信息卡片增强**：
   - 从只显示 4 个字段扩展到显示所有环境配置字段
4. **截图与证据关联**：
   - 如果 `DefectContext.screenshot_refs` 存在，在缺陷详情面板中内嵌截图缩略图

**涉及文件**：
- `src/report/html-report.ts`

**验收标准**：
- HTML 报告在浏览器中渲染正常，无 JS 错误
- 缺陷详情面板可正常展开/折叠
- 响应式布局在移动端正常显示
- `npm run lint` 无错误

---

### 步骤 6：增强交互式 HTML 报告（interactive-html-report.ts）

**目标**：在交互式 HTML 中为每个缺陷增加与静态报告同等的文字描述能力，同时保留并增强现有的交互功能。

**具体变更**：
1. **缺陷卡片重构**：
   - 每个缺陷项从当前的 `severity-badge + type + desc + location` 扩展为可展开卡片
   - 展开后显示 4 个区块：
     - **问题描述**：test_case_name、description、error_type
     - **问题定位**：file_path（带高亮样式）、line_number、function_name、module_name
     - **上下文环境**：输入参数 JSON 预览、预期 vs 实际对比表格、stack_trace 代码块
     - **分析建议**：possible_reasons 列表、solution_suggestions 列表、confidence 进度条
2. **截图证据集成**：
   - 如果缺陷关联了 `screenshot_refs`，在缺陷卡片中显示截图缩略图
   - 点击截图调用已有的 `zoomImage` 功能
3. **搜索与过滤增强**：
   - 在现有 severity 过滤基础上，新增按 `type`、`test_case_name`、`function_name` 过滤
   - 新增全局搜索框，搜索缺陷描述、定位信息、分析建议中的文本
4. **保留现有交互功能**：
   - Before/After 图片对比滑块
   - 图片标注功能
   - 暗/亮模式切换
   - PDF 导出
   - 可折叠区块

**涉及文件**：
- `src/report/interactive-html-report.ts`

**验收标准**：
- 所有现有交互功能正常工作
- 新增过滤和搜索功能正常
- 暗/亮模式下新样式均正确渲染
- `npm run lint` 无错误

---

### 步骤 7：完善引擎和各 Capability 的缺陷收集

**目标**：确保所有测试执行过程中产生的异常、失败和警告都被捕获并转化为结构化 Defect。

> **注意**：缺陷映射的核心逻辑在 `src/report/defect-mappers.ts`（8 个映射函数），引擎通过 `mapAllCapabilityResults(this.results)` 在 `generateReport()` 中调用。本步骤的重点是：(1) 修复引擎中静默 catch 的异常，(2) 让各 capability 返回更丰富的结果，(3) 映射器填充 `analysis`/`solution`。

**具体变更**：
1. **`src/core/engine.ts`**：
   - `runLayoutTests()` 第 190-199 行：`findVisualRegression` 的 `catch` 块不再静默吞异常，改为调用 `createDefectFromError(error, context)`（来自 `defect-mappers.ts`）将异常转化为 `Defect` 并收集到 `this.catchedDefects`
   - `runInteractionTests()` 第 226-236 行：交互测试的 `catch` 块同样改为转化异常为 `Defect`
   - 新增 `catchedDefects: Defect[]` 私有字段
   - 在 `generateReport()` 中将 `catchedDefects` 与 `mapAllCapabilityResults` 的结果合并
2. **`src/report/defect-mappers.ts`**（已在步骤 2 中扩展）：
   - 各映射器已填充 `analysis` 和 `solution` 字段（步骤 2 完成）
   - `mapConsoleErrorsToDefects` 补充缺失的 `evidence` 字段
3. **`src/capabilities/layout/visual-regression.ts`**：
   - `BaselineMissingError` 增加 `toDefect()` 方法或在映射器中专门处理此错误类型
   - 当前 `findVisualRegression` 在 `is_regression === true` 时已返回 `VisualDiffResult`，映射器已生成包含 `diff_regions`、`total_diff_percentage` 的 Defect
4. **`src/capabilities/layout/console-errors.ts`**：
   - 修复潜在的竞态条件：`page.reload()` 后立即返回可能丢失事件，需增加等待逻辑确保控制台事件收集完毕
5. **`src/capabilities/interaction/click-observer.ts`**：
   - 当前 `aggregate_status` 为 `ERROR`、`NO_RESPONSE`、`UNEXPECTED_CHANGE`、`DEGRADED_OBSERVATION` 时，映射器已生成包含完整上下文的 Defect
   - 确保 `click-observer` 返回的结果包含 `pre_click_validation` 和 `error_detection` 上下文信息
6. **`test-compliance-full-enhanced.js`**：
   - 每个页面测试失败时，将 `error.message` 和页面状态转化为结构化 Defect
   - 在最终 JSON 报告中新增 `defects` 数组和 `analysis` 字段
   - 考虑是否应迁移到使用项目的 `UITestError` 类型系统（当前完全未使用）

**涉及文件**：
- `src/core/engine.ts`
- `src/report/defect-mappers.ts`（步骤 2 已扩展）
- `src/capabilities/layout/visual-regression.ts`
- `src/capabilities/layout/console-errors.ts`
- `src/capabilities/interaction/click-observer.ts`
- `src/capabilities/performance/web-vitals.ts`（如有需要）
- `test-compliance-full-enhanced.js`

**验收标准**：
- 运行测试后，所有异常均在报告中有对应的 Defect 记录
- 每个 Defect 至少包含 `test_case`（`TestCaseInfo`）、`description`、`type`、`severity`
- 引擎中的空 `catch` 块已被替换为缺陷收集逻辑
- `npm run lint` 无错误

---

### 步骤 8：修复 Schema 校验和补充单元测试

**目标**：修复 JSON Schema 与 TypeScript 类型的严重不一致（当前 Schema 过时），并确保所有新增/修改功能有测试覆盖。

> **紧急问题**：当前 `schemas/ui-health-report.json` 中 `location` 和 `evidence` 被定义为 `string`（但 TS 中已是结构化对象），缺少 `analysis`、`solution`、`context`、`test_case`、`execution`、`pages`、`summary` 等字段，且 `additionalProperties: false` 导致合法字段验证失败。此问题应在步骤 1 中一并修复，此处补充测试确保一致性。

**具体变更**：
1. **`schemas/ui-health-report.json`**（步骤 1 已修复，此处验证）：
   - 确认 `DefectLocation`、`DefectEvidence`、`DefectContext`、`DefectAnalysis`、`DefectSolution`、`TestCaseInfo`、`ExecutionResult` 定义正确
   - 确认 `Defect`、`Environment`、`UIHealthReport` 的 properties 与 TS 一致
   - 确认 `additionalProperties` 设置合理（允许扩展字段或严格匹配）
2. **`src/self-test/suites/report-schema.test.ts`**：
   - 更新测试用例，使用新的 `UIHealthReport` 结构生成测试数据
   - 新增测试：验证 `detailed_report.md` 和 `test_report.txt` 文件存在且内容非空
   - 新增测试：验证 `Defect` 的 `context`、`analysis`、`solution` 字段可被正确序列化并通过 Schema 校验
3. **新增 `src/report/__tests__/defect-mappers.test.ts`**：
   - 测试 `createDefectFromError` 对各类错误的转换
   - 测试 `generateAnalysis` 对分析和建议的生成
   - 测试 `enrichDefects` 对批量缺陷的增强
   - 测试各映射器正确填充 `analysis` 和 `solution` 字段
4. **`src/report/__tests__/`**（新建目录）：
   - `generator.test.ts` — 测试所有 6 种输出文件均正确生成
   - `html-report.test.ts` — 测试 HTML 包含缺陷详情面板

**涉及文件**：
- `schemas/ui-health-report.json`（步骤 1 已修复，此处验证）
- `src/self-test/suites/report-schema.test.ts`
- 新建 `src/report/__tests__/defect-mappers.test.ts`
- 新建 `src/report/__tests__/generator.test.ts`
- 新建 `src/report/__tests__/html-report.test.ts`

**验收标准**：
- `npm test` 全部通过
- `npm run self-test` 全部通过
- 新增单元测试覆盖率 ≥ 85%
- JSON Schema 校验与 TypeScript 类型完全一致

---

### 步骤 9：端到端验证与清理

**目标**：运行完整的合规测试，验证优化后的报告输出符合预期。

**执行步骤**：
1. 运行 `npm run build` 确保 TypeScript 编译通过
2. 运行 `npm run lint` 确保无类型错误
3. 运行 `npm test` 确保所有测试通过
4. 运行 `node test-compliance-full-enhanced.js` 生成真实测试报告
5. 人工检查生成的报告文件：
   - `summary.md` — 确认包含结构化文字描述
   - `detailed_report.md` — 确认包含所有 4 个维度
   - `ui_health_report.json` — 确认包含扩展的 Defect 字段
   - `test_report.txt` — 确认是纯文本且信息完整
   - `*.html`（如果生成）— 确认交互功能正常
6. 检查 `test-output-full/` 中的输出，确认截图与文字描述关联正确

**验收标准**：
- 所有 lint、test、build 命令通过
- 生成的所有报告文件内容完整、格式正确
- 图片、JSON、文本描述三种格式并存且信息一致

---

## 四、文件变更清单

| 文件路径 | 变更类型 | 说明 |
|---------|---------|------|
| `src/types/report.ts` | 修改 | 补充 `DefectContext`（`stack_trace`、`browser_logs`、`screenshot_refs`、`test_step`）、`DefectAnalysis`（`references`）、`DefectLocation`（`module_name`）、`Environment`（扩展字段） |
| `src/report/defect-mappers.ts` | 修改 | 扩展现有映射器填充 `analysis`/`solution`，新增 `createDefectFromError`、`generateAnalysis`、`enrichDefects` |
| `src/report/generator.ts` | 修改 | 增强 Markdown 内容（4 维度描述），新增 `detailed_report.md` 和 `test_report.txt` 输出 |
| `src/report/summary.ts` | 修改 | 修复硬编码 `./output` 路径，改为接受 `outputDir` 参数 |
| `src/report/html-report.ts` | 修改 | 新增缺陷详情面板和环境信息 |
| `src/report/interactive-html-report.ts` | 修改 | 重构缺陷卡片，新增搜索/过滤/证据集成 |
| `src/report/actions.ts` | 引用 | `DEFECT_CONFIDENCE` 和 `DEFECT_FIX_SUGGESTIONS` 供 `defect-mappers.ts` 引用 |
| `src/core/engine.ts` | 修改 | 修复空 `catch` 块，新增 `catchedDefects` 字段，异常转化为 Defect |
| `src/capabilities/layout/visual-regression.ts` | 修改 | `BaselineMissingError` 增加 `toDefect()` 或在映射器中专门处理 |
| `src/capabilities/layout/console-errors.ts` | 修改 | 修复竞态条件，补充 `evidence` 字段 |
| `src/capabilities/interaction/click-observer.ts` | 修改 | 确保返回结果包含 `pre_click_validation` 和 `error_detection` 上下文 |
| `schemas/ui-health-report.json` | 修改 | **紧急修复**：与 TypeScript 类型完全同步（当前严重过时） |
| `test-compliance-full-enhanced.js` | 修改 | 测试脚本生成结构化 Defect |
| `src/self-test/suites/report-schema.test.ts` | 修改 | 更新 Schema 校验测试 |
| `src/report/__tests__/defect-mappers.test.ts` | 新建 | 映射器和分析函数单元测试 |
| `src/report/__tests__/generator.test.ts` | 新建 | 报告生成器单元测试 |
| `src/report/__tests__/html-report.test.ts` | 新建 | HTML 报告单元测试 |

> **注意**：`src/report/defect-analyzer.ts`（原计划新建）不再需要，其功能合并到 `src/report/defect-mappers.ts`。`src/types/error.ts` 无需修改。

---

## 五、风险与回退策略

| 风险 | 缓解措施 |
|------|---------|
| 类型扩展导致向后不兼容 | 所有新增字段均为 `optional`，旧代码优雅降级 |
| 错误堆栈解析在不同环境差异 | `defect-analyzer.ts` 中使用防御性编程，解析失败时字段为空而非报错 |
| HTML/MD 报告体积膨胀 | 提供折叠面板，默认只显示摘要；详情按需展开 |
| 测试覆盖率不足 | 每个新增模块配套单元测试，目标覆盖率 ≥ 85% |
| 现有交互式报告功能被破坏 | 改动前先通读 `interactive-html-report.ts` 的 JS 逻辑，确保事件绑定不变 |

---

## 六、交付物

1. **扩展后的 TypeScript 类型系统** — 支持完整的问题描述、定位、上下文、分析字段
2. **缺陷分析引擎** — `src/report/defect-analyzer.ts` 及单元测试
3. **4 种报告格式** — JSON（数据）+ Markdown（详细文本）+ 纯文本（CI 日志）+ HTML（可视化）
4. **增强的报告内容** — 每个缺陷均包含 4 个维度的结构化文字描述
5. **完善的缺陷收集链路** — 从 engine 到 capability 的全链路缺陷捕获
6. **更新的 JSON Schema** — `schemas/ui-health-report.json` 与代码类型一致
7. **完整的单元测试覆盖** — 新增模块 85%+ 覆盖率

---

## 七、时间顺序与依赖关系

```
步骤 1（补充类型字段 + 修复 Schema）← 紧急：Schema 严重过时
   ↓
步骤 2（增强 defect-mappers.ts 填充 analysis/solution）← 依赖步骤 1
   ↓
步骤 7（完善引擎缺陷收集）← 依赖步骤 1、2
   ↓
步骤 3（增强 Markdown 报告）← 依赖步骤 1、2
步骤 4（增强 JSON/文本报告）← 依赖步骤 1、2
步骤 5（增强静态 HTML）← 依赖步骤 1、2
步骤 6（增强交互 HTML）← 依赖步骤 1、2
   ↓
步骤 8（补充单元测试）← 依赖步骤 1-7
   ↓
步骤 9（端到端验证）← 依赖步骤 1-8
```

**建议按步骤顺序执行，每个步骤完成后运行 `npm run lint` 确保类型安全。**

---

## 八、已识别的额外问题

| 问题 | 说明 | 建议 |
|------|------|------|
| **`UITestError` 类型系统未被使用** | `src/types/error.ts` 定义了 `ErrorCode`、`ErrorCategory`、`UITestError`、`ErrorPropagationRule`，但引擎和映射器完全未使用 | 需决策：是集成到缺陷收集链路中（让引擎抛出 `UITestError` 而非原始 `Error`），还是废弃此类型 |
| **`summary.ts` 硬编码路径** | `src/report/summary.ts` 硬编码 `./output` 路径，与引擎传入的 `outputDir` 不一致 | 步骤 3 一并修复 |
| **`console-errors.ts` 竞态条件** | `page.reload()` 后立即返回，可能在事件收集完成前返回结果 | 步骤 7 一并修复 |
| **`defect-mappers.ts` 缺少 `evidence`** | `mapConsoleErrorsToDefects` 未填充 `evidence` 字段 | 步骤 2 一并修复 |
| **`actions.ts` 查找表与映射器割裂** | `DEFECT_CONFIDENCE` 和 `DEFECT_FIX_SUGGESTIONS` 仅服务于 `Action`，未回馈给 `Defect.analysis`/`Defect.solution` | 步骤 2 统一引用 |
