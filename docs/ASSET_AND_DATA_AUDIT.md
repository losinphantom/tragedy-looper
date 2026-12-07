# 原版素材与基础盒数据盘点报告（ASSET_AND_DATA_AUDIT.md）

本报告基于对三个**只读**参考目录的实盘核查与视觉抽检生成（零写入外部目录）：
- `D:/LX/tregecy`（`asset/classified_v2/`、`pdf/06-tragedy-looper-rulebook.pdf`、`data/reference/`）
- `D:/LX/tragedy/.worktrees/knowledge-base`（`Tragedy_Looper_Masterbook.pdf`、`en-tragedylooper-mc-masterbook-v2.pdf`、`TRAGEDY_LOOPER-RULEBOOK_WEB_02.01.23.pdf`）
- `C:/Users/Jupiter/_tmp_tragedy_looper_site/data/base-game/`（`characters.jsonc`、`plots.jsonc`、`roles.jsonc`、`incidents.jsonc`、`tragedys.jsonc`、`scripts.jsonc`）

---

## 1. 总体盘点结论

| 核查维度 | 目标基线（基础盒） | 实测齐备状态 | 关键发现与已修复缺陷 |
| :--- | :--- | :---: | :--- |
| **NPC 角色卡面** | 18 名基础盒角色 | **18 / 18 齐备** | `classified_v2/角色卡面` 共 31 张（18 基础 + 13 扩充），已精确区分「刑警（基础）」与「刑侦警察/鉴识员（扩充）」，并锁定「意外因素 = Mystery Boy」；发现中文修订印制卡面与 2014 英文版有 8 处数值/标签差异（见第 4 节） |
| **行动卡面与卡背** | 34 张行动卡 + 4 张卡背 | **34 / 34 + 4 / 4 齐备** | **重大修错**：旧仓把脚本家第 2 张「不安+1」（`6_第1页-3.PNG`）误标为「不安移除」，导致 `#3` 至 `#26` 整整 **24 张行动卡全部错位 1 格**；本次已通过逐张视觉核验彻底纠正 |
| **版图与 Token** | 4 象限主棋盘 + 2 数据板 + Token | **6 / 6 版图 + 12 / 12 唯一 Token 齐备** | 4 象限版图坐标与原书 p.4 完全一致（左上医院 / 右上神社 / 左下都市 / 右下学校）；13 张 Token 中 `8_第1页-1` 与 `8_第1页-13` 为完全重复的大人物「领地」标记，已去重保留高清 `400×400` 版 |
| **官方基础剧本** | 10 个官方基础剧本（2 First Steps + 8 Basic Tragedy） | **10 / 10 齐备** | `Masterbook.pdf`（p.17–29）提供完整故事、剧作家提示与胜利条件；`scripts.jsonc` 提供 10 剧本完整结构化表；核查发现 `#8 Those with Antibodies` 在 `scripts.jsonc` 中存在重复 `conspiracyTheorist` 异常（违反上限 1），详见第 5 节 |
| **权威规则书 PDF** | 基础盒全套规则与扩充参考 | **4 份全齐** | `06-tragedy-looper-rulebook.pdf`（44 页 2014 英文玩家手册）、`Tragedy_Looper_Masterbook.pdf`（40 页基础剧作家手册）、`TRAGEDY_LOOPER-RULEBOOK_WEB_02.01.23.pdf`（16 页 2023 新版规则书）、`en-tragedylooper-mc-masterbook-v2.pdf`（28 页午夜圆环剧作家手册） |

---

## 2. 确定性 WebP 压缩前后体积对比

脚本路径：[scripts/sync-assets.py](../scripts/sync-assets.py)（输出至 `apps/web/public/assets/`，清单生成于 [packages/content/src/asset-manifest.json](../packages/content/src/asset-manifest.json)）。

| 素材类别 | 同步数量 | 统一输出宽度 / 质量 | 原始 PNG 体积 | 压缩后 WebP 体积 | 体积节省 |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **基础盒角色卡面**（`character`） | 18 | 440 px / q=82 | 14.12 MB | **0.91 MB** | 93.6% |
| **行动卡面**（`action_card`） | 34 | 300 px / q=82 | 11.56 MB | **0.83 MB** | 92.8% |
| **行动卡背**（`card_back`） | 4 | 300 px / q=82 | 1.06 MB | **0.06 MB** | 94.3% |
| **版图与数据板**（`board`） | 6 | 960 / 591 px / q=80 | 14.83 MB | **0.84 MB** | 94.3% |
| **唯一指示物**（`token`） | 12 | 160 px / q=85 | 1.26 MB | **0.08 MB** | 93.7% |
| **基础盒合计** | **74** | — | **42.83 MB** | **2.71 MB** | **93.7%** |

> 对比旧仓 `D:/LX/tregecy/asset/` 整体 `1.40 GB` 原始扫描图与 303 份重复文件，新仓仅入库 `2.71 MB` 轻量 WebP（降幅 **99.8%+**）。未入库资源仍安全留存于只读参考源中，包括：13 张扩充角色卡面、54 张公开信息表扫描件、10 张非公开信息表扫描件、54 张非行动卡背与 303 份重复文件。

---

## 3. 基础盒 18 名 NPC 角色卡面精确映射表

| 规范 ID | 中文卡面名 | 英文原名 | 源文件（`classified_v2/角色卡面/`） | 输出 WebP 路径 |
| :--- | :--- | :--- | :--- | :--- |
| `boy_student` | 男学生 | Boy Student | `6_第11页-99.PNG` | `/assets/characters/boy_student.webp` |
| `girl_student` | 女学生 | Girl Student | `6_第13页-110.PNG` | `/assets/characters/girl_student.webp` |
| `rich_mans_daughter` | 大小姐 | Rich Man's Daughter | `6_第14页-121.PNG` | `/assets/characters/rich_mans_daughter.webp` |
| `class_rep` | 班长 | Class Rep | `6_第12页-100.PNG` | `/assets/characters/class_rep.webp` |
| `mystery_boy` | 意外因素 | Mystery Boy | `6_第12页-101.PNG` | `/assets/characters/mystery_boy.webp` |
| `shrine_maiden` | 巫女 | Shrine Maiden | `6_第14页-124.PNG` | `/assets/characters/shrine_maiden.webp` |
| `alien` | 异世界人 | Alien | `6_第12页-102.PNG` | `/assets/characters/alien.webp` |
| `godly_being` | 神格 | Godly Being | `6_第12页-103.PNG` | `/assets/characters/godly_being.webp` |
| `police_officer` | 刑警 | Police Officer | `6_第14页-125.PNG` | `/assets/characters/police_officer.webp` |
| `office_worker` | 上班族 | Office Worker | `6_第14页-126.PNG` | `/assets/characters/office_worker.webp` |
| `informer` | 情报贩子 | Informer | `6_第15页-127.PNG` | `/assets/characters/informer.webp` |
| `pop_idol` | 偶像 | Pop Idol | `6_第12页-104.PNG` | `/assets/characters/pop_idol.webp` |
| `journalist` | 媒体记者 | Journalist | `6_第12页-105.PNG` | `/assets/characters/journalist.webp` |
| `boss` | 大人物 | Boss | `6_第12页-106.PNG` | `/assets/characters/boss.webp` |
| `doctor` | 医生 | Doctor | `6_第15页-128.PNG` | `/assets/characters/doctor.webp` |
| `patient` | 入院患者 | Patient | `6_第15页-129.PNG` | `/assets/characters/patient.webp` |
| `nurse` | 护士 | Nurse | `6_第12页-107.PNG` | `/assets/characters/nurse.webp` |
| `henchman` | 手下 | Henchman | `6_第12页-108.PNG` | `/assets/characters/henchman.webp` |

> **未同步的 13 张扩充角色卡面（留待后续扩充包按需引入）**：学者（`109`）、幻想（`111`）、刑侦警察/鉴识员（`112`）、A.I.（`113`）、教师（`114`）、转校生（`115`）、军人（`116`）、黑猫（`117`）、小女孩（`118`）、教祖（`119`）、模仿者（`120`）、御神木（`122`）、妹妹（`123`）。

---

## 4. 关键规则与印制版次差异清单（需 Phase 1 前拍板）

经逐页比对 **2014 Z-Man 英文原书（`06-tragedy-looper-rulebook.pdf` + `Tragedy_Looper_Masterbook.pdf`）**、**2023 新版规则书（`TRAGEDY_LOOPER-RULEBOOK_WEB_02.01.23.pdf`）** 与 **中文扫描卡面（`classified_v2`，属日版再版/惨剧 Rooper X 修订版）**，发现以下必须明确口径的差异项：

1. **`Paranoia Virus` 转化阈值（`≥ 3` vs `> 3`）**
   - 2014 Z-Man 英文原书 p.36 印为 `more than 3 Paranoia`（即 `> 3`，实际是日文「3 以上」的著名历史误译）；
   - 日文原版、2023 版规则书 p.14 与开源站 `plots.jsonc` 均为 `3 or more`（即 `≥ 3`）。
   - **建议**：Phase 1 引擎默认采用官方勘误后的 `≥ 3`，同时保留配置开关以兼容严格 2014 英文版。
2. **基础 18 名角色卡面数值口径（2014 Z-Man 英文原版 vs 中文扫描修订版）**
   - **大小姐（Rich Man's Daughter）**：英文版 3 心发动 vs 中文卡面 1 心发动；
   - **神格（Godly Being）**：英文版 3 心查凶 / 5 心去阴谋、标签 `man/woman` vs 中文卡面 2 心 / 3 心、标签 `学生/女性`；
   - **护士（Nurse）**：英文版 2 心 vs 中文卡面 3 心；
   - **异世界人（Alien）**：英文版禁入 `Hospital` vs 中文卡面无禁入区；
   - **上班族（Office Worker）**：英文版禁入 `School`（Masterbook 剧本 #1 教学显式提到）vs 中文卡面无禁入区；
   - **入院患者（Patient）**：英文版标签 `boy` vs 中文卡面印为 `少女`；
   - **意外因素（Mystery Boy）**：英文版无轮回限制 3 心公开 vs 中文卡面「第 2 轮回起」3 心公开；
   - **医生（Doctor）**：英文版 p.20 为带好感拒绝身份即可由剧作家按同好感条件发动；中文卡面注明「有友好无视且不安 ≥ 2 时脚本家也可在脚本家能力阶段使用」。
   - **建议**：鉴于首期主线以 44 页英文原书 + 10 个原版官方剧本（如剧本 #1 明确依赖「上班族禁入学校」）为真源，**建议引擎逻辑以 2014 原版英文数值为准**，或在 Phase 1 提供「经典原版 / 修订再版」两套静态角色配置表，避免卡面文字与引擎数值对不上造成玩家困惑。

---

## 5. 官方 10 个基础剧本齐备性与异常盘点

来源：`C:/Users/Jupiter/_tmp_tragedy_looper_site/data/base-game/scripts.jsonc`（`set: "Tragedy Looper"` #1–#10）与 `Tragedy_Looper_Masterbook.pdf`（p.17–29）。

| 编号 | 剧本原名 | 剧集 | 轮回 / 难度 | 天数 | 角色数 | 事件数 | 校验状态与备注 |
| :---: | :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **#1** | The First Script | `firstSteps` | 3 (难度 1) | 4 | 6 | 2 | 完整；Masterbook 附逐日教学脚本 |
| **#2** | Prevailing Secrecy | `firstSteps` | 4 (难 1) / 3 (难 3) | 5 | 6 | 3 | 完整 |
| **#3** | Young Women's Battlefield | `basicTragedy` | 4 (难 2) / 3 (难 4) | 6 | 9 | 3 | 完整 |
| **#4** | Lesser of Two Evils | `basicTragedy` | 4 (难 3) / 3 (难 4) | 7 | 9 | 4 | 完整 |
| **#5** | The Secret That Was Kept | `basicTragedy` | 4 (难 3) / 3 (难 5) | 7 | 9 | 5 | 完整 |
| **#6** | The Future of the Gods | `basicTragedy` | 4 (难 4) | 7 | 9 | 4 | 完整；含延迟进场（`godlyBeing` 第 3 轮回入场） |
| **#7** | Mirror Passcode | `basicTragedy` | 4 (难 4) / 3 (难 6) | 7 | 9 | 4 | 完整；`mysteryBoy` 持剧外身份 `cultist`（合法特性） |
| **#8** | Those with Antibodies | `basicTragedy` | 5 (难 5) / 4 (难 6) | 4 | 10 | 4 | **发现数据异常**：`scripts.jsonc` 将 `richStudent` 与 `informer` 同时标为 `conspiracyTheorist`（超过该身份 `maxLimit=1`）；参照原版规则及 NT 改版，`informer` 应核查修正为 `person` |
| **#9** | Prologue | `basicTragedy` | 5 (难 5) / 4 (难 7) | 7 | 9 | 4 | 完整 |
| **#10** | Neverending Happy & Sad Story | `basicTragedy` | 4 (难 8) | 6 | 11 | 5 | 完整；含 `mysteryBoy=brain`、`godlyBeing` 第 4 轮回入场、`boss` 领地 `School`、特殊规则「剧作家移除 `Forbid Goodwill`」 |

> **缺口说明**：`scripts.jsonc` 中 10 个官方基础剧本的 `story` / `mastermindHints` / `victory-conditions` 字段写为 `"See Tragedy Looper Mastermind Handbook"`，但对应完整英文文本已全部在只读源 `Tragedy_Looper_Masterbook.pdf`（p.17–29）中确认齐备，Phase 1/3 可直接提取并中文化入库，无任何实质缺失。
