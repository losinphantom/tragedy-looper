# AGENTS.md — 惨剧轮回（Tragedy Looper）工程规范

本文件为 `D:/111/tragedy-looper` 仓库的权威协作指南。任何后续会话在改动代码或文档前，必须先遵守本规范与 [docs/DESIGN.md](docs/DESIGN.md)。

## 1. 语言与真源纪律
- **全仓文档、提交说明与代码注释统一使用简体中文**；代码标识符、命令、文件路径及英文规则专有名词对照保留原文。
- **架构与规则单一真源**：一切引擎行为、状态分层、视角防泄密边界、联机协议与 UI 交互规范以 [docs/DESIGN.md](docs/DESIGN.md) 为准。
- **素材与数据核对记录**：见 [docs/ASSET_AND_DATA_AUDIT.md](docs/ASSET_AND_DATA_AUDIT.md) 与 `packages/content/src/asset-manifest.json`。
- **只读外部参考源（严禁写入）**：
  - `D:/LX/tregecy`（原版分类卡图 `asset/classified_v2/` 与 44 页 Z-Man 英文玩家手册 `pdf/06-tragedy-looper-rulebook.pdf`）
  - `D:/LX/tragedy/.worktrees/knowledge-base`（官方 `Tragedy_Looper_Masterbook.pdf`、`en-tragedylooper-mc-masterbook-v2.pdf`、2023 版规则书 `TRAGEDY_LOOPER-RULEBOOK_WEB_02.01.23.pdf`）
  - `C:/Users/Jupiter/_tmp_tragedy_looper_site/data`（开源惨剧站 `base-game` 等结构化参考数据）

## 2. 绝对禁止事项（红线）
1. **严禁引入 `boardgame.io`** 或任何 CommonJS 胶水封装；全仓保持纯现代 ESM（`"type": "module"`）与原生 TypeScript。
2. **严禁复刻旧仓碎片化 `atoms/` 文档体系**（按自然语言句子碎拆百篇 Markdown）。规则落地必须遵循「强类型静态目录 + 集中边界裁定表 + 可执行 Vitest 单测」三层结构。
3. **严禁向客户端泄露机密状态**：`SecretScenario`、剧作家/他人手牌与未翻开的暗置牌必须由服务端通过 `projectView(state, seat)` 裁剪后再下发；严禁把静态素材清单（`asset-manifest`）塞进动态对局状态。
4. **严禁将大体积原始扫描 PNG / PSD / 原始 PDF 提交进 Git**；前端仅消费经 `scripts/sync-assets.py` 确定性生成的轻量 WebP（位于 `apps/web/public/assets/`）。
5. **严禁破坏 `packages/engine` 与 `packages/protocol` 的平台无关性**：两包不得依赖 Node HTTP/WS、浏览器 DOM 或 Cloudflare API，确保单端口 Node 服务端与未来 Cloudflare Durable Objects 适配器均可无痛复用。
6. **严禁退回表单后台式 UI**：前端必须保持 `100vh` 一屏无滚动暗夜日式悬疑牌桌与严格 2×2 地点棋盘，禁止给角色卡堆满常驻 `+1/-1` 按钮。

## 3. 仓库结构与依赖方向
```text
tragedy-looper/
├── AGENTS.md                         # 本工程规范
├── docs/
│   ├── DESIGN.md                     # 架构、规则真源、边界裁定与 UI/联机规格
│   └── ASSET_AND_DATA_AUDIT.md       # 原版素材与 18 人/10 剧本盘点与缺口报告
├── scripts/
│   └── sync-assets.py                # 确定性素材同步与 WebP 压缩脚本（Pillow）
├── packages/
│   ├── shared/                       # 基础领域类型、枚举、2x2 拓扑常量（零运行时依赖）
│   ├── content/                      # 静态素材清单、角色/行动牌/剧集/剧本目录（依赖 shared）
│   ├── engine/                       # 同核双模纯 TS 确定性内核（依赖 shared, content）
│   └── protocol/                     # 宿主无关 WS 联机协议与消息契约（依赖 shared）
└── apps/
    ├── server/                       # 单端口 Node HTTP + WebSocket 服务端（静态前端 + 大厅 + WSS）
    └── web/                          # React 19 + Vite 暗夜悬疑推理牌桌前端
```
依赖方向单向无环：`shared` → `content` / `protocol` → `engine` → `server` / `web`。

## 4. 常用命令与提交门禁
- 同步与压缩基础盒素材：`npm run sync:assets`（需本机 Python 3.11+ 与 Pillow）
- 全仓类型检查：`npm run typecheck`
- 全仓构建：`npm run build`
- 自动化测试：`npm test`
- 提交前必须确保 `npm run typecheck && npm run build && npm test` 全绿；提交说明用中文且以动词开头（如「初始化」「实现」「修复」「补充」）。
