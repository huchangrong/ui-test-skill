# UI Test Skill

AI驱动的UI测试工程助手，基于Playwright构建九维度点击观测能力。

## 概述

ui-test-skill 是一个面向前端质量保障的自动化测试技能，通过九个独立维度对Web页面进行全面检测与评估，帮助团队在开发流程中快速发现UI缺陷。

## 九维度能力

| 维度 | 说明 |
|------|------|
| click-observation | 点击观测 — 捕获点击行为与响应状态 |
| visual-regression | 视觉回归 — 像素级对比截图差异 |
| accessibility-audit | 无障碍审计 — 基于axe-core的WCAG合规检测 |
| performance-profiling | 性能剖析 — 页面加载与运行时性能指标采集 |
| layout-validation | 布局校验 — DOM结构与CSS布局一致性检查 |
| cross-browser-testing | 跨浏览器测试 — 多浏览器渲染一致性验证 |
| interaction-flow | 交互流程 — 用户操作路径与状态流转验证 |
| responsive-check | 响应式检测 — 多视口下布局适配性验证 |
| element-state-inspection | 元素状态检查 — 组件可见性、可交互性及状态断言 |

## 测试模式

- **quick** — 快速模式，执行3个核心维度，适用于CI快速门禁
- **standard** — 标准模式，覆盖5个主要维度，适用于日常开发验证
- **deep** — 深度模式，全9维度完整检测，适用于发布前质量门禁
- **exploratory** — 探索模式，侧重交互发现与响应式验证，适用于探索性测试

## 使用方式

通过触发关键词（如"测试页面"、"check layout"、"visual regression"等）激活技能，根据选择的模式自动编排对应维度的测试流程并输出结构化报告。
