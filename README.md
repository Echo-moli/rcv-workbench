# RCV Workbench · 通用前端逆向复活工程平台

面向**规格缺失型遗留系统（Specification-Missing Legacy Systems）**的 **RCV（Reverse – Contract – Verify & Harden）** 三阶段通用前端逆向重构与实证工程平台。**不限于微信小程序**，全面原生支持 **React / Next.js / TypeScript、Vue 2 & 3 / Nuxt、Web H5/SPA、微信小程序、SourceMap (`.js.map`) 琥珀包与 HAR 抓包**，并内置“智能导游小程序”作为标准基准样本。

平台集成交互式 Web 可视化工作台与本地 Node.js 通用 AST 静态分析 CLI，依据目标前端类型自动适配工程产物：OpenAPI 3.0.3 契约、W3C PROV-O 溯源图谱、最小上下文 AI 门控包、PostgreSQL/PostGIS 种子数据、3-2-1 容灾脚本、**Playwright 双浏览器 / Automator 2026 自动化套件**与实证统计报告。

## 核心能力全景

### 1. R 阶段（Reverse · 多前端逆向建模与可重构决策）
- **多前端可视化解析器（Web）**：支持 React、Vue、Web H5、微信小程序、SourceMap (`.map`) 与 HAR 抓包浏览器端零上传解析，反推功能设计、PRD、API 文档与拓扑。
- **通用多前端 AST + 模板 + SourceMap + HAR 分析 CLI (`tools/mini-rev-analyzer`)**：基于 `@babel/parser`、`@babel/traverse` 与 `htmlparser2`，同时支持：
  - **React / Vue / Web H5**：`fetch`、`axios`、`axios.create()` 跨过程封装追踪、`<Route>` / `router.push` / `navigate()` 路由图、`useState` / `ref` / `reactive` 状态机、`localStorage` / `sessionStorage` 契约、Vue `<template>` `v-for`/`v-if`/`{{}}` 字段拼接；
  - **微信小程序**：`app.json` 路由与分包、僵尸组件识别、`wx.request` / `wx.cloud.callFunction` 跨过程追踪、`setData` → WXML 拼接与 `wx.Storage` 契约；
  - **SourceMap (`.map`) & HAR (`.har`)**：自动拆包 `sourcesContent` 送入全量 AST 流水线，并提取 HAR 真实响应样例作为高置信度 `trace` 证据；
  - 自动标记 `UNRESOLVED_DYNAMIC` 动态 URL（禁止脚本猜测）、生成 SHA-256 资产封存清单，并导出可直接导入 Web 工作台的 `rcv-dataset.json`。
- **三维可重构性模型与证据安全硬门控**：采用 $S = 0.40e + 0.35v + 0.25(1 - c)$（1–5 线性归一化），内建硬门控（$E < 3.5$ 强制禁止归入 A 级），在 125 个离散整数态上均衡切分为 A=31 (24.8%) / B=51 (40.8%) / C=43 (34.4%)，支持交互式 What-If 试算。
- **多样本 JSON Schema 增量合并 & W3C PROV-O 血缘图谱**：归并端侧缓存样本（`required` / 可选 / `nullable` / `enum`）并与 AST 字段交并比对；生成标准 JSON-LD `prov-o.jsonld`。
- **四维透视联动**：手机 CT 透视、Three.js 3D 软件城市（战争迷雾）、D3 圆形打包指纹矩阵与交互式状态机模拟器。

### 2. C 阶段（Contract · 契约先行重建与数据治理）
- **OpenAPI 3.0.3 治理与 Prism 双模联调**：生成带 `x-evidence-source` / `x-confidence` / `x-prov-entity` 扩展的 OpenAPI 3.0.3 YAML，内建 Spectral 规则校验与 oasdiff 破坏性变更检测；支持 Prism Mock 与 Prism Proxy（`501 → Mock` 绞杀切流）双模仿真。
- **防腐适配层（ACL）**：按接口粒度切换 `MOCK` / `ADAPTED_V1` / `CANARY_V2`，导出 `field-mapping.yaml`、`error-code-map.yaml` 与 Fastify TypeScript 中间件。
- **四段式最小上下文 AI 门控闭环**：针对单接口自动组装 OpenAPI 切片 + PostgreSQL/PostGIS DDL + 防幻觉约束 + 正反验收用例，支持实测静态安全检查（SQL 参数化、密钥硬编码）与契约幻觉字段拦截，并可导出 Fastify 路由脚手架。
- **2026 三路部署选型雷达**：量化对比轻量自建（Lighthouse + PostGIS）、微信云托管（`wx.cloud.callContainer` 免备案通道）与 CloudBase 2026 PG 模式。
- **五步种子管道与 GIS 坐标归一化**：纯 TS 实现 WGS-84 ↔ GCJ-02 ↔ BD-09 纠偏与球面距离计算，执行景区围栏、外键、媒体协议、三级溯源四项一致性校验，生成同步 SHA-256 批次指纹与 PostGIS 导入 SQL。

### 3. V 阶段（Verify & Harden · 复活验证、容灾加固与实证实验室）
- **多维覆盖率与 2026 `miniprogram-automator` 双环境套件**：独立报告操作覆盖率、Schema 覆盖率与页面可用率；导出适配 Win11 + Node 24 的兼容启动器（绕过 `cli.bat` CVE-2024-27980、`App.evaluate()` 超时降级与 9420 双重健康探活）。
- **3-2-1 跨云容灾演练与一键复现包（IaC）**：交互式删服自愈演练 + 实时导出 `docker-compose.yml`、`scripts/dr-restore.sh`、GitHub Actions 每日 `pg_dump` + `rclone crypt` 备份工作流、到期预警脚本与《DR 演练手册》。
- **实证统计实验室**：内置精确双尾 Wilcoxon 符号秩检验（验证 $N \ge 6$ 显著性门槛）、Cliff's $\delta$ / Rank-Biserial $r$、SUS 10 题计算器与 Nielsen 发现率曲线、复杂度配对平衡交叉排程器，一键导出符合 Baltes et al. (2026) 指南的实证报告。

## 快速开始

### 启动 Web 工作台
```bash
npm install
npm run dev
```

### 运行全量质量门控（类型检查 + 回归测试 + 生产构建）
```bash
npm run quality:gate
```

### 使用本地 CLI 分析任意前端源码（React / Vue / Web H5 / 微信小程序 / .map / .har）
```bash
# 1. 对任意前端项目目录执行通用 AST + 模板 + SourceMap + HAR 静态分析
npm run analyze -- /path/to/frontend-project --out ./rcv-analysis-output
# 输出包含 route-graph.json / component-deps.json / api-inventory.raw.json /
# page-fsm.json / storage-contract.json / legacy-sha256-manifest.json / rcv-dataset.json
# 将生成的 rcv-dataset.json 通过页面右上角「导入」即可载入全部视图！

# 2. 对原始遗留资产目录生成只读 SHA-256 证据封存清单
npm run seal -- /path/to/legacy-assets --out ./legacy-sha256-manifest.json

# 3. 初始化标准 RCV Monorepo 目录骨架
npm run scaffold:monorepo -- ./my-rcv-monorepo
```

## 部署说明
项目内置 `cloudflare.config.ts`，支持 Cloudflare Workers Static Assets SPA 静态部署；`.github/workflows/ci.yml` 已配置自动运行 `npm run quality:gate`。
