# 原版素材与基础盒数据盘点报告（ASSET_AND_DATA_AUDIT.md）

本报告基于对三个**只读**参考目录的实盘核查与视觉抽检生成（零写入外部目录）：
- `D:/LX/tregecy`（`asset/classified_v2/`、`pdf/06-tragedy-looper-rulebook.pdf`、`data/reference/`）
- `D:/LX/tragedy/.worktrees/knowledge-base`（`Tragedy_Looper_Masterbook.pdf`、`en-tragedylooper-mc-masterbook-v2.pdf`、`TRAGEDY_LOOPER-RULEBOOK_WEB_02.01.23.pdf`）
- `C:/Users/Jupiter/_tmp_tragedy_looper_site/data/base-game/`（`characters.jsonc`、`plots.jsonc`、`roles.jsonc`、`incidents.jsonc`、`tragedys.jsonc`、`scripts.jsonc`）

---

## 1. 总体盘点结论

| 核查维度 | 目标基线（基础盒） | 实测齐备状态 | 关键发现与已修复缺陷 |
| :--- | :--- | :---: | :--- |
| **NPC 角色卡面** | 18 名基础盒角色 | **18 / 18 齐备（已像素复核定案）** | `classified_v2/角色卡面` 共 31 张（18 基础 + 13 扩充），已精确区分「刑警（基础）」与「刑侦警察/鉴识员（扩充）」，并锁定「意外因素 = Mystery Boy」；**已按中文扫描卡面实图逐张像素复核定案**，清除初版盘点的 7 处视觉误读，仅保留 1 处真实中文再版差异（见第 4 节） |
| **行动卡面与卡背** | 34 张行动卡 + 4 张卡背 | **34 / 34 + 4 / 4 齐备** | **重大修错**：旧仓把脚本家第 2 张「不安+1」（`6_第1页-3.PNG`）误标为「不安移除」，导致 `#3` 至 `#26` 整整 **24 张行动卡全部错位 1 格**；本次已通过逐张视觉核验彻底纠正 |
| **版图与 Token** | 4 象限主棋盘 + 2 数据板 + Token | **6 / 6 版图 + 12 / 12 唯一 Token 齐备** | 4 象限版图坐标与原书 p.4 完全一致（左上医院 / 右上神社 / 左下都市 / 右下学校）；13 张 Token 中 `8_第1页-1` 与 `8_第1页-13` 为完全重复的大人物「领地」标记，已去重保留高清 `400×400` 版 |
| **官方基础剧本** | 10 个官方基础剧本（2 First Steps + 8 Basic Tragedy） | **10 / 10 齐备（已定案）** | `classified_v2/非公开信息表` 10 张原图实盘核实正是官方 ①～⑩ 中文实体脚本家卡；`Masterbook.pdf`（p.17–29）提供完整故事、剧作家提示与胜利条件；经核对原版脚本家卡 `6_第11页-97.PNG`，已实锤修正 `scripts.jsonc` 中 `#8 抗体携带者` 的 `informer` 重复身份笔误，正式定案为 `person`（路人） |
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

## 4. 关键规则与印制版次口径定案（已由作者正式锁定）

以下 3 项曾跨版次存在分歧的口径已全部拍板定案，Phase 1 实现 `packages/content` 与 `packages/engine` 时严格按定案执行：

1. **`Paranoia Virus` 转化阈值 — 已定案：`≥ 3`**
   - **正式口径**：采用日文原版、2023 版规则书（`TRAGEDY_LOOPER-RULEBOOK_WEB_02.01.23.pdf` p.14）与开源站 `plots.jsonc` 的官方勘误版 **`≥ 3`**（平民不安 ≥ 3 时在轮回中实时转为连环杀手）。
   - **历史备忘**：2014 Z-Man 英文原书 p.36 印为 `more than 3 Paranoia`（即 `> 3`），系日文「3 以上」历史误译，不再采用。
2. **基础 18 名角色卡面数值口径 — 已按实图逐张像素复核定案**
   - **正式口径**：`packages/content` 中的 18 名基础 NPC 数值、标签、禁入区与好感能力 **100% 与项目实际渲染的中文扫描 WebP 卡面（`apps/web/public/assets/characters/*.webp`）像素级一致**，确保所见即所得。
   - **Phase 1 独立盲审勘误说明**：初版盘点曾误记 8 处中文卡面与 2014 英文原书差异；经 Phase 1 两轮独立盲审及 Lead 复核原图，**其中 7 处属初版视觉误读，已彻底更正为实图真值**，中文卡面与 2014 英文原书**唯一真实存在的再版差异仅 1 处**：
     - **意外因素（Mystery Boy）— 唯一真实中文再版差异**：3 心能力原文明确「**不是第二个以上的轮回就不能使用**。公开这个角色的身份。这个能力不能被友好无视或者绝对友好无视拒绝。」（即 `minLoop: 2`；2014 英文版无轮回限制）。
   - **已更正的 7 处初版误读备忘（全部与 2014 英文原书一致）**：
     - **大小姐（Rich Man's Daughter）**：不安临界 = `1`，好感能力 = **3 心**（限 `school`/`city`，同区 1 角色含自身 +1 友好；初版把左上角不安临界 1 误当 1 心）；
     - **神格（Godly Being）**：不安临界 = `3`，标签 = **`男性`、`女性`**（`man`/`woman`），好感能力 = **3 心（1/L 公开任一事件犯人）/ 5 心（同区角色或版图 -1 阴谋）**；
     - **护士（Nurse）**：不安临界 = `3`，好感能力 = **2 心**（免友好拒绝，同区自身以外发狂角色 -1 不安；初版把左上角不安临界 3 误当 3 心）；
     - **异世界人（Alien）**：右上 2×2 地图左上格明确红 `×`，**禁入 `hospital`**；
     - **上班族（Office Worker）**：右上 2×2 地图右下格明确红 `×`，**禁入 `school`**（与 Masterbook 剧本 #1 教学完全一致）；
     - **入院患者（Patient）**：标签 = **`少年`（`boy`）**，禁入 `shrine`/`city`/`school`；
     - **医生（Doctor）**：2 心能力原文逐字为「移除自身以外同一区域的角色的一个不安标记；或者放置一个不安标记。这个角色如果具有友好无视，并且被放置了**两个或者更多的友好标记（`goodwill >= 2`）**，那么在脚本家的能力阶段，脚本家可以使用这个能力。」（初版误写为不安 ≥ 2）。
   - **另附 1 处卡面 vs 开源 JSONC 核证**：**刑警（Police Officer）** 5 心（1/L）守护标记在中文卡面与 2014 英文原卡 p.20 均未排除自身（可选同区含自身任意 1 角色），开源 `characters.jsonc` 误写为 `another`。

---

## 5. 官方 10 个基础剧本齐备性与核定结果

来源：只读中文实体脚本家卡（`D:/LX/tregecy/asset/classified_v2/非公开信息表/6_第10页-89.PNG`～`6_第11页-98.PNG`）、`Tragedy_Looper_Masterbook.pdf`（p.17–29）与 `C:/Users/Jupiter/_tmp_tragedy_looper_site/data/base-game/scripts.jsonc`（`set: "Tragedy Looper"` #1–#10）。

| 编号 | 中文原卡剧本名 / 英文原名 | 脚本家卡源文件 | 剧集 | 轮回 / 难度 | 天数 | 角色数 | 事件数 | 核定状态与备注 |
| :---: | :--- | :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **#1** | ① 初来乍到 / The First Script | `6_第10页-89.PNG` | `firstSteps` | 3 (难 1) / 2 (难 6) | 4 | 6 | 2 | 已核定；补全 2 轮回高难档（见主角卡 `6_第9页-79.PNG` 与 Masterbook p.17）；上班族禁入学校与原书教学一致 |
| **#2** | ② 守护秘密 / Prevailing Secrecy | `6_第11页-91.PNG` | `firstSteps` | 4 (难 1) / 3 (难 3) | 5 | 6 | 3 | 已核定 |
| **#3** | ③ 少女们的战场 / Young Women's Battlefield | `6_第11页-92.PNG` | `basicTragedy` | 4 (难 2) / 3 (难 4) | 6 | 9 | 3 | 已核定 |
| **#4** | ④ 两害相较取其轻 / Lesser of Two Evils | `6_第11页-93.PNG` | `basicTragedy` | 4 (难 3) / 3 (难 4) | 7 | 9 | 4 | 已核定 |
| **#5** | ⑤ 被隐藏的秘密 / The Secret That Was Kept | `6_第11页-94.PNG` | `basicTragedy` | 4 (难 3) / 3 (难 5) | 7 | 9 | 5 | 已核定 |
| **#6** | ⑥ 诸神的未来 / The Future of the Gods | `6_第11页-95.PNG` | `basicTragedy` | 4 (难 4) | 7 | 9 | 4 | 已核定；含延迟进场（`godly_being` 第 3 轮回入场） |
| **#7** | ⑦ 镜子密码 / Mirror Passcode | `6_第11页-96.PNG` | `basicTragedy` | 4 (难 4) / 3 (难 6) | 7 | 9 | 4 | 已核定；`mystery_boy` 持剧外身份 `cultist`（合法特性） |
| **#8** | ⑧ 抗体携带者 / Those with Antibodies | `6_第11页-97.PNG` | `basicTragedy` | 5 (难 5) / 4 (难 6) | 4 | 10 | 4 | **已核实定案（修正开源数据笔误）**：见下方专项核查结论 |
| **#9** | ⑨ 序章 / Prologue | `6_第11页-98.PNG` | `basicTragedy` | 5 (难 5) / 4 (难 7) | 7 | 9 | 4 | **已勘误定案**：Day 4 自杀（女学生），纠正脚本家卡印 Day 3 笔误（主角卡 `6_第10页-88.PNG` 与 `scripts.jsonc` 均为 Day 4） |
| **#10** | ⑩ 无尽的快乐和悲伤故事 / Neverending Happy & Sad Story | `6_第10页-90.PNG` | `basicTragedy` | 4 (难 7/8) | 6 | 11 | 5 | **已定案**：`mystery_boy=brain`、`godly_being` 第 4 轮回入场、`boss` 领地 `school`、移除 `Forbid Goodwill`；Day 5 事件按中文主角卡/脚本家卡双卡一致定案为 `butterfly_effect`（犯人：护士） |

### 剧本 #8《抗体携带者 / Those with Antibodies》专项核查定案
- **核查依据 1（`Tragedy_Looper_Masterbook.pdf` p.27）**：原书仅印故事背景、剧作家提示与 2 条胜利条件（蝴蝶效应触发、手下末日好感 ≤ 2），未在手册正文印角色身份表（官方规则 p.16 说明角色表印在独立实体脚本家卡上）。
- **核查依据 2（中文实体脚本家卡 `非公开信息表/6_第11页-97.PNG` 原图抄录）**：
  - 主线：`改变未来计划`（Change of Future）；支线：`因果之线`（Threads of Fate）、`病毒式妄想传播`（Paranoia Virus）；
  - **10 名角色身份表**：**大小姐 = 误导者（`conspiracy_theorist`）**、**巫女 = 邪教徒（`cultist`）**、**手下 = 时间旅行者（`time_traveler`）**，**情报贩子 = 路人（`person`）**，其余 6 人（女学生、班长、刑警、上班族、医生、入院患者）均为 **路人（`person`）**；
  - **4 起预定事件**：Day 1 蝴蝶效应（大小姐）、Day 2 邪气污染（手下）、Day 3 流传（医生）、Day 4 行踪不明（刑警）。
- **最终定案**：开源站 `scripts.jsonc` 第 971 行将 `informer` 多标了一次 `conspiracyTheorist` 确系录入笔误（与原版卡片及 `Conspiracy Theorist` 上限 1 规则冲突）；本项目 Phase 1 入库剧本 #8 时严格以实体脚本家卡为准，**定案 `informer = person`**。

> **文案待整理提示**：`scripts.jsonc` 中 10 个官方基础剧本的 `story` / `mastermindHints` / `victory-conditions` 字段写为 `"See Tragedy Looper Mastermind Handbook"`，对应完整英文文本已全部在只读源 `Tragedy_Looper_Masterbook.pdf`（p.17–29）中确认齐备，待 Phase 1/3 统一翻译整理入库。
