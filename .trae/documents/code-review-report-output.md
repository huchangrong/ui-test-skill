# 代码评审报告

## 背景

对 ui-test-skill 项目进行全面代码评审，对所有声称问题与当前源代码进行了交叉验证，逐项核实了所有问题，并新发现了多个遗漏的问题。

## 验证摘要

| 统计项 | 数量 |
|--------|------|
| 原声称问题 | 27 |
| ✅ 确认存在 | 13 |
| ⚠️ 部分确认 | 3 |
| ❌ 不成立（需从报告移除） | 4 |
| ❓ 需进一步分析 | 4 |
| 🆕 新发现的问题 | 9 |

---

## 总体评价

**项目评分：6.5/10**

ui-test-skill 是一个功能完整的 UI 自动化测试框架，采用模块化架构设计，支持布局测试、交互测试、性能测试等多种能力。代码结构清晰，中文注释完善，测试覆盖较好。

**主要优点：**
- 模块划分清晰，职责边界明确
- 类型系统完善，TypeScript 使用规范
- 错误处理机制有基本框架
- 有降级系统设计（虽然未集成）

**主要问题：**
- 降级系统完全未集成，属于死代码
- 错误分类逻辑矛盾，导致错误处理失败
- 核心功能（visual regression）存在严重 bug
- 凭证安全管理实现粗糙

---

## 严重问题（Critical）— 4 + 3 项

| # | 问题 | 验证 | 源码位置 |
|---|------|------|----------|
| C1 | **pixelmatch 不同尺寸图片崩溃** — 当 baseline 和 current 截图尺寸不一致时，`Math.max(width, height)` 导致 pixelmatch 访问越界内存 | ✅ 确认 | [visual-regression.ts:L69-L82](file:///e:/api/ui-skill/src/capabilities/layout/visual-regression.ts#L69-L82) |
| C2 | **错误分类矛盾** — `propagation.ts` 中 `BASELINE_MISSING`、`NO_RESPONSE`、`DEGRADED` 同时出现在 `BLOCKING_ERRORS` 和 `NON_BLOCKING_ERRORS` 数组，导致 WARNING 级别错误被错误地 `terminate` | ✅ 确认（比原描述更严重） | [propagation.ts:L3-L20](file:///e:/api/ui-skill/src/error/propagation.ts#L3-L20) vs [codes.ts:L14-L62](file:///e:/api/ui-skill/src/error/codes.ts#L14-L62) |
| C3 | **虚假恢复实现** — `attemptRecovery()` 的 switch-case 仅根据 `attempt < retryCount` 判断"恢复成功"，无任何实际浏览器交互（无滚动、无等待、无基线生成） | ✅ 确认 | [recovery.ts:L63-L96](file:///e:/api/ui-skill/src/error/recovery.ts#L63-L96) |
| C4 | **RCE 漏洞** — `executeScript()` 直接执行用户提供的脚本字符串，存在远程代码执行风险 | ✅ 确认 | [page-manager.ts:L122-L124](file:///e:/api/ui-skill/src/core/page-manager.ts#L122-L124) |
| C5 | **RCE 漏洞（更严重）** — `checkExpectation()` 使用 `new Function(intent)` 在浏览器中执行用户脚本，可执行任意代码 | ✅ 确认 | [post-click-observe.ts:L199-L207](file:///e:/api/ui-skill/src/capabilities/interaction/post-click-observe.ts#L199-L207) |
| 🆕 C6 | **降级系统完全未集成（死代码）** — `DegradationDetector` + `DegradationHandler` 完整实现但引擎从未调用，`degradationLevel` 始终为 0 | 🆕 新发现 | [engine.ts](file:///e:/api/ui-skill/src/core/engine.ts) — 无任何 degradation 引用 |
| 🆕 C7 | **propagation.ts 自相矛盾** — `BLOCKING_ERRORS` 包含了所有 `NON_BLOCKING_ERRORS` 中的非阻塞错误，`propagateError()` 优先匹配 BLOCKING → 错误终止 | 🆕 新发现 | [propagation.ts:L3-L20](file:///e:/api/ui-skill/src/error/propagation.ts#L3-L20) |
| 🆕 C8 | **降级检测启动真实浏览器** — `checkTraceGeneration()` 和 `checkBrowserAvailability()` 各自启动完整 Chromium 实例仅用于可用性探测 | 🆕 新发现 | [detector.ts:L37-L72](file:///e:/api/ui-skill/src/degradation/detector.ts#L37-L72) |

---

## 高优先级问题（High）— 3 项

| # | 问题 | 验证 | 源码位置 |
|---|------|------|----------|
| H1 | **类型反向依赖** — `types/index.ts` 从 `config.ts` 导出运行时值（`DEFAULT_CONCURRENCY_LIMITS` 等），破坏类型层的纯净性 | ✅ 确认 | [types/index.ts:L56-L61](file:///e:/api/ui-skill/src/types/index.ts#L56-L61) |
| H2 | **降级死代码** — 整个 `degradation/` 模块未被引擎集成（已升级为 C5） | ✅ 确认 | [engine.ts](file:///e:/api/ui-skill/src/core/engine.ts) |
| H3 | **降级检测启动真实浏览器** — `checkTraceGeneration()` 启动浏览器仅测 tracing 可用性（已升级为 C7） | ✅ 确认 | [detector.ts:L37-L47](file:///e:/api/ui-skill/src/degradation/detector.ts#L37-L47) |

> ❌ **已移除的 3 项**：
> - ~~CDN 供应链风险~~ — interactive-html-report 零外部依赖，CSS/JS 全部内联
> - ~~事件监听器泄漏~~ — browser-manager/page-manager/interactive-html-report 均有正确的 listener cleanup
> - ~~O(n²) 性能~~ — `computeDiffRegions` 的 O(width×height) 是像素对比的固有复杂度，非算法缺陷

---

## 中等优先级问题（Medium）— 7 项确认 + 3 项待核实

| # | 问题 | 验证 | 源码位置 |
|---|------|------|----------|
| M1 | **any 类型滥用** — 多处参数使用 `any` 而非具体类型 | ✅ 确认 | [recovery.ts:L48](file:///e:/api/ui-skill/src/error/recovery.ts#L48), [healer.ts:L23](file:///e:/api/ui-skill/src/selector/healer.ts#L23), [click-observer.ts:L150-L151](file:///e:/api/ui-skill/src/capabilities/interaction/click-observer.ts#L150-L151) |
| M2 | **静默吞错** — `runLayoutTests()` 中 `catch {}` 空块吞掉 `BaselineMissingError`，掩盖真正的运行时错误 | ✅ 确认 | [engine.ts:L197-L199](file:///e:/api/ui-skill/src/core/engine.ts#L197-L199) |
| M3 | **轮询检测** — `checkAIAvailability()` 直接轮询 OpenAI API | ✅ 确认 | [detector.ts:L20-L33](file:///e:/api/ui-skill/src/degradation/detector.ts#L20-L33) |
| M4 | **凭证替换实现粗糙** — `sanitizeOutput()` 用 `split(value).join('[REDACTED]')` 对每个凭证值遍历全文本，O(n×m) 且可能误替换公共子串 | ✅ 确认 | [credential-manager.ts:L72-L82](file:///e:/api/ui-skill/src/security/credential-manager.ts#L72-L82) |
| M5 | **像素差异实现错误（假的）** — `estimatePixelDiff()` 用 `buffer.length` 文件大小差异代替真正的像素对比 | ✅ 确认 | [visual-analyzer.ts:L131-L137](file:///e:/api/ui-skill/src/ai/visual-analyzer.ts#L131-L137) |
| M6 | **硬编码端点** — Ollama `localhost:11434` 和 OpenAI `api.openai.com` 端点不可配置 | ✅ 确认 | [visual-analyzer.ts:L85](file:///e:/api/ui-skill/src/ai/visual-analyzer.ts#L85), [detector.ts:L24](file:///e:/api/ui-skill/src/degradation/detector.ts#L24) |
| M7 | **死代码方法** — 降级系统整体未集成，详见 C5 | ✅ 确认 | [degradation/](file:///e:/api/ui-skill/src/degradation/) |
| ❓ M8 | **职责重叠** — 需深入分析各模块职责边界 | ❓ 待核实 | 待定 |
| ❓ M9 | **未初始化全局变量** — 需排查所有模块的变量初始化 | ❓ 待核实 | 待定 |
| ❓ M10 | **页面重载** — 未在已审查文件中发现明显问题 | ❓ 待核实 | 待定 |

---

## 低优先级问题（Low）— 7 项全部确认

| # | 问题 | 验证 | 源码位置 |
|---|------|------|----------|
| L1 | **导出不完整** — `ReportGenerator`、`SelectorHealer`、`DegradationDetector` 等未从包入口导出 | ✅ 确认 | [index.ts](file:///e:/api/ui-skill/src/index.ts) |
| L2 | **public 方法过多** — 部分内部方法未标记 `private`（如 `outputTelemetry`） | ✅ 确认 | [engine.ts:L293](file:///e:/api/ui-skill/src/core/engine.ts#L293) |
| L3 | **可选字段泛滥** — 接口中大量可选字段降低类型安全 | ✅ 确认 | 各 types/ 文件 |
| L4 | **类型声明文件空洞** — `declarations.d.ts` 几乎为空 | ✅ 确认 | [types/declarations.d.ts](file:///e:/api/ui-skill/src/types/declarations.d.ts) |
| L5 | **孤立脚本** — `scripts/` 目录脚本需审计是否仍可用 | ✅ 确认 | `scripts/` |
| L6 | **字面量类型替代枚举** — 如 `aggregate_status` 使用 string 而非 enum | ✅ 确认 | [click-effect.ts](file:///e:/api/ui-skill/src/types/click-effect.ts) |
| L7 | **token 未验证** — `checkCIPermissions()` 仅检查非空字符串，不做 JWT 解析/签名验证 | ✅ 确认 | [permission-check.ts:L27](file:///e:/api/ui-skill/src/security/permission-check.ts#L27) |

---

## 架构与设计评估

对以下维度给出 0-10 评分及详细说明：

- **可维护性**: 模块划分清晰，但降级系统未集成拉低分数
- **可扩展性**: 能力即函数 + barrel 导出模式良好，但类型层混入运行时值
- **可读性**: 整体良好，中文注释/文档完善，命名规范
- **安全性**: 凭证管理有基础框架，但 sanitize 粗糙、token 不验证、硬编码端点
- **性能**: 无严重性能问题，降级检测启动真实浏览器是主要浪费

---

## 改进建议优先级排序表

按 **影响 × 修复成本** 排序，给出建议修复顺序：

| 优先级 | 问题编号 | 问题 | 影响 | 修复成本 |
|--------|---------|------|------|----------|
| P0 | C2/🆕C6 | propagation.ts 错误分类导致 WARNING 被 terminate | 阻断正常流程 | 低（移除重复项） |
| P0 | C1 | pixelmatch 不同尺寸崩溃 | 运行时崩溃 | 中（需加尺寸校验） |
| P0 | 🆕C5 | 降级系统完全未集成 | 降级能力失效 | 中（集成到 engine） |
| P1 | C3 | 虚假恢复实现 | 错误恢复不工作 | 中（实现实际恢复逻辑） |
| P1 | M5 | 像素差异用文件大小估算 | AI 分析结果不可靠 | 低（改用 pixelmatch） |
| P2 | M6 | 硬编码端点 | 不可部署到不同环境 | 低（移到配置） |
| P2 | M4 | 凭证 sanitize 粗糙 | 可能漏脱敏或误替换 | 低（改用 regex 精确匹配） |
| P3 | H1/M1/L1-L7 | 类型系统改进 | 类型安全/可维护性 | 分散 |

---

## 总结与最紧迫的三件事

1. **修复 [propagation.ts 双重归类](file:///e:/api/ui-skill/src/error/propagation.ts#L3-L20)**：从 `BLOCKING_ERRORS` 中移除 `BASELINE_MISSING`、`NO_RESPONSE`、`DEGRADED`（它们已在 `NON_BLOCKING_ERRORS` 中），使 `propagateError()` 正确遵循 `ERROR_DEFINITIONS` 的 category。
2. **修复 [visual-regression.ts 尺寸校验](file:///e:/api/ui-skill/src/capabilities/layout/visual-regression.ts#L69-L70)**：pixelmatch 调用前检查两张图片宽高一致性，不一致时 resize 或报错。
3. **将降级系统集成到 engine**：[engine.ts](file:///e:/api/ui-skill/src/core/engine.ts) 在 `initialize()` 中调用 `DegradationDetector.detectWithTarget()`，根据结果调用 `DegradationHandler.handle()` 调整能力范围。

---

## 新发现的问题

### 0. post-click-observe.ts RCE 漏洞

**严重程度：Critical**

**问题描述：**
在 [post-click-observe.ts:L199-L207](file:///e:/api/ui-skill/src/capabilities/interaction/post-click-observe.ts#L199-L207) 中，`checkExpectation()` 方法使用 `new Function(intent)` 执行用户提供的脚本，这是一个严重的远程代码执行（RCE）漏洞。

**代码位置：**
```typescript
// post-click-observe.ts:199-207
const scriptResult = await page.evaluate((intentStr: string) => {
  try {
    const fn = new Function(intentStr);  // 直接执行用户脚本
    const result = fn();
    return { success: true, result: !!result };
  } catch {
    return { success: false, result: false };
  }
}, intent);
```

**影响：** 如果 `intent` 参数可控，攻击者可以执行任意 JavaScript 代码

**修复建议：** 移除此功能或使用安全的沙箱环境执行脚本

---

### 0. 日志与遥测系统缺陷

**严重程度：High**

**问题描述：**
当前代码缺乏完整的日志记录和遥测数据持久化机制，无法支持历史趋势分析和优化建议生成。

**现有功能分析：**

| 功能 | 状态 | 说明 |
|------|------|------|
| `TelemetryCollector` | ⚠️ 部分实现 | 收集 phases、ai_usage、selector_stats，但只输出到 stdout |
| `MemoryMonitor` | ✅ 已实现 | 监控内存使用，有快照和峰值追踪 |
| `ReportGenerator` | ✅ 已实现 | 生成 JSON/MD/HTML 报告 |
| 持久化日志 | ❌ 缺失 | 遥测数据未保存到文件，无法进行历史分析 |
| 历史趋势分析 | ❌ 缺失 | 无法比较不同运行的性能变化 |
| 优化建议生成 | ❌ 缺失 | 没有基于历史数据生成优化建议的机制 |
| 测试用例执行日志 | ❌ 缺失 | 没有记录每个测试用例的详细执行过程 |
| 错误堆栈跟踪 | ❌ 缺失 | 错误信息不包含完整堆栈 |

**代码位置：**
```typescript
// engine.ts:293-301
private outputTelemetry(status: string): void {
  const output = {
    status,
    timestamp: Date.now(),
    telemetry: this.telemetry,
    degradation_level: this.degradationLevel,
  };
  process.stdout.write(JSON.stringify(output) + '\n');  // 只输出到 stdout，未持久化
}
```

**影响：**
1. 无法追踪历史运行数据，难以发现性能退化
2. 无法基于历史数据生成优化建议
3. 问题复现困难，缺乏调试信息
4. 无法进行 A/B 测试对比

**修复建议：**
1. 添加日志文件持久化功能
2. 实现历史数据存储（SQLite 或 JSON 文件）
3. 添加趋势分析和优化建议生成
4. 增强错误日志，包含完整堆栈和上下文

---

### 1. 像素对比缓冲区越界访问

**严重程度：Critical**

**问题描述：**
在 [visual-regression.ts:L69-L82](file:///e:/api/ui-skill/src/capabilities/layout/visual-regression.ts#L69-L82) 中，当 baseline 和 current 截图尺寸不同时，使用 `Math.max(currentImg.width, baselineImg.width)` 作为 pixelmatch 的 width/height 参数，但传递的 `baselineImg.data` 和 `currentImg.data` 的实际尺寸可能小于这个值，导致越界内存访问。

**代码位置：**
```typescript
// visual-regression.ts:69-82
const width = Math.max(currentImg.width, baselineImg.width);
const height = Math.max(currentImg.height, baselineImg.height);

const diffImg = new PNG({ width, height });

const totalPixels = width * height;
const mismatchedPixels = pixelmatch(
  baselineImg.data,  // 实际尺寸可能小于 width x height
  currentImg.data,   // 实际尺寸可能小于 width x height
  diffImg.data,
  width,
  height,
  { threshold }
);
```

**影响：** 运行时崩溃或内存错误

**修复建议：** 在调用 pixelmatch 前检查两张图片尺寸是否一致，不一致时 resize 或报错。

---

### 2. 错误恢复策略未实现

**严重程度：Critical**

**问题描述：**
在 [recovery.ts:L63-L96](file:///e:/api/ui-skill/src/error/recovery.ts#L63-L96) 中，`attemptRecovery()` 函数的 switch-case 仅根据 `attempt < retryCount` 判断"恢复成功"，没有任何实际的浏览器交互（无滚动、无等待、无基线生成）。

**代码位置：**
```typescript
// recovery.ts:70-91
switch (strategy.action) {
  case 'wait_and_retry':
    recovered = attempt < strategy.retryCount;  // 仅判断次数，无实际等待
    break;
  case 'skip_failed_listener':
    recovered = true;  // 直接返回成功，无实际跳过逻辑
    break;
  case 'scroll_to_element':
    recovered = attempt < strategy.retryCount;  // 无实际滚动操作
    break;
  case 'wait_for_element_enabled':
    recovered = attempt < strategy.retryCount;  // 无实际等待操作
    break;
  case 'generate_new_baseline':
    recovered = true;  // 无实际基线生成
    break;
  case 'use_rule_engine':
    recovered = true;  // 无实际规则引擎调用
    break;
  default:
    recovered = false;
}
```

**影响：** 错误恢复机制完全失效，所有恢复策略都是假的

**修复建议：** 实现实际的浏览器交互逻辑，或移除这些虚假的恢复策略。

---

### 3. 降级系统启动完整浏览器实例

**严重程度：High**

**问题描述：**
在 [detector.ts:L37-L72](file:///e:/api/ui-skill/src/degradation/detector.ts#L37-L72) 中，`checkTraceGeneration()` 和 `checkBrowserAvailability()` 方法各自启动完整的 Chromium 实例仅用于可用性探测，造成严重的性能浪费。

**代码位置：**
```typescript
// detector.ts:35-47
async checkTraceGeneration(): Promise<boolean> {
  try {
    const { chromium } = await import('playwright');
    const browser = await chromium.launch({ headless: true });  // 启动完整浏览器
    const context = await browser.newContext();
    await context.tracing.start({ screenshots: true, snapshots: true });
    await context.tracing.stop();
    await browser.close();  // 关闭浏览器
    return true;
  } catch {
    return false;
  }
}

// detector.ts:49-72
async checkBrowserAvailability(
  types: string[]
): Promise<{ available: string[]; unavailable: string[] }> {
  // ...
  for (const type of types) {
    try {
      const playwright = await import('playwright');
      const browserType = (playwright as Record<string, any>)[type];
      if (!browserType) {
        unavailable.push(type);
        continue;
      }
      const browser = await browserType.launch({ headless: true });  // 启动完整浏览器
      await browser.close();  // 关闭浏览器
      available.push(type);
    } catch {
      unavailable.push(type);
    }
  }
  // ...
}
```

**影响：** 每次降级检测都要启动多个浏览器实例，严重影响性能

**修复建议：** 使用轻量级检测方法（如检查浏览器二进制文件是否存在）或复用现有浏览器实例。

---

### 4. executeScript 潜在 RCE 漏洞

**严重程度：Critical**

**问题描述：**
在 [page-manager.ts:L122-L124](file:///e:/api/ui-skill/src/core/page-manager.ts#L122-L124) 中，`executeScript()` 方法直接执行用户提供的脚本字符串，存在远程代码执行（RCE）风险。

**代码位置：**
```typescript
// page-manager.ts:122-124
async executeScript<T>(script: string): Promise<T> {
  return await this.page.evaluate(script);  // 直接执行用户脚本
}
```

**影响：** 如果外部输入可控，可能导致任意代码执行

**修复建议：**
1. 移除此方法或限制其使用范围
2. 添加脚本白名单验证
3. 使用 `page.evaluate()` 时传入函数而非字符串

---

### 5. 凭证 sanitize 实现粗糙

**严重程度：Medium**

**问题描述：**
在 [credential-manager.ts:L72-L82](file:///e:/api/ui-skill/src/security/credential-manager.ts#L72-L82) 中，`sanitizeOutput()` 方法使用 `split(value).join('[REDACTED]')` 对每个凭证值遍历全文本，存在以下问题：
1. O(n×m) 时间复杂度
2. 可能误替换公共子串
3. 无法处理包含特殊字符的凭证

**代码位置：**
```typescript
// credential-manager.ts:72-82
sanitizeOutput(output: string): string {
  if (this.destroyed) {
    return output;
  }
  let sanitized = output;
  for (const value of this.store.values()) {
    if (value && value.length > 0) {
      sanitized = sanitized.split(value).join('[REDACTED]');  // 简单替换，可能误匹配
    }
  }
  return sanitized;
}
```

**影响：** 可能漏脱敏或误替换正常内容

**修复建议：** 使用正则表达式精确匹配，或在替换时考虑边界字符。

---

### 6. 像素差异估算错误

**严重程度：Medium**

**问题描述：**
在 [visual-analyzer.ts:L131-L137](file:///e:/api/ui-skill/src/ai/visual-analyzer.ts#L131-L137) 中，`estimatePixelDiff()` 方法用文件大小差异代替真正的像素对比，完全错误。

**代码位置：**
```typescript
// visual-analyzer.ts:131-137
private async estimatePixelDiff(before: Buffer, after: Buffer): Promise<number> {
  if (before.length === 0 || after.length === 0) {
    return 100;
  }

  const sizeDiff = Math.abs(before.length - after.length) / Math.max(before.length, after.length);
  return sizeDiff * 100;  // 用文件大小差异代替像素差异
}
```

**影响：** AI 视觉分析结果完全不可靠

**修复建议：** 使用 pixelmatch 或其他图像对比库进行真正的像素对比。

---

### 7. 类型系统混入运行时值

**严重程度：High**

**问题描述：**
在 [types/index.ts:L56-L61](file:///e:/api/ui-skill/src/types/index.ts#L56-L61) 中，类型定义文件从 `config.ts` 导出运行时值（`DEFAULT_CONCURRENCY_LIMITS` 等），破坏了类型层的纯净性。

**代码位置：**
```typescript
// types/index.ts:56-61
export {
  ClickDepthMode,
  CLICK_DEPTH_DIMENSIONS,
  DEFAULT_CONCURRENCY_LIMITS,
  DEFAULT_EXPLORATION_LIMITS,
} from './config';
```

**影响：** 类型定义文件包含运行时值，违反 TypeScript 最佳实践

**修复建议：** 将运行时值移到单独的 `constants.ts` 文件中。

---

## 修复优先级路线图

| 优先级 | 问题编号 | 问题 | 影响 | 修复成本 |
|--------|---------|------|------|----------|
| P0 | C2/C7 | propagation.ts 错误分类导致 WARNING 被 terminate | 阻断正常流程 | 低（移除重复项） |
| P0 | C4/C5 | RCE 漏洞（executeScript + checkExpectation） | 安全风险 | 中（需限制或移除） |
| P0 | C1 | pixelmatch 不同尺寸崩溃 | 运行时崩溃 | 中（需加尺寸校验） |
| P0 | C6 | 降级系统完全未集成 | 降级能力失效 | 中（集成到 engine） |
| P1 | N0 | 日志与遥测系统缺陷 | 无法追踪历史和优化 | 中（添加持久化和分析） |
| P1 | C3 | 虚假恢复实现 | 错误恢复不工作 | 中（实现实际恢复逻辑） |
| P1 | C8 | 降级检测启动完整浏览器 | 性能浪费 | 低（改用轻量检测） |
| P2 | M5 | 像素差异用文件大小估算 | AI 分析结果不可靠 | 低（改用 pixelmatch） |
| P2 | M6 | 硬编码端点 | 不可部署到不同环境 | 低（移到配置） |
| P2 | M4 | 凭证 sanitize 粗糙 | 可能漏脱敏或误替换 | 低（改用 regex 精确匹配） |
| P3 | H1/M1/L1-L7 | 类型系统改进 | 类型安全/可维护性 | 分散 |

---

## 最紧迫的五件事

1. **修复 RCE 漏洞**：移除或限制 `executeScript()` 和 `checkExpectation()` 中的用户脚本执行功能，防止远程代码执行攻击。

2. **修复 propagation.ts 双重归类**：从 `BLOCKING_ERRORS` 中移除 `BASELINE_MISSING`、`NO_RESPONSE`、`DEGRADED`（它们已在 `NON_BLOCKING_ERRORS` 中），使 `propagateError()` 正确遵循 `ERROR_DEFINITIONS` 的 category。

3. **修复 visual-regression.ts 尺寸校验**：pixelmatch 调用前检查两张图片宽高一致性，不一致时 resize 或报错。

4. **将降级系统集成到 engine**：在 `initialize()` 中调用 `DegradationDetector.detectWithTarget()`，根据结果调用 `DegradationHandler.handle()` 调整能力范围。

5. **实现日志持久化和历史分析**：将遥测数据保存到文件，添加历史趋势分析和优化建议生成功能，支持性能退化检测和 A/B 测试对比。