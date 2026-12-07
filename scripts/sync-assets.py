#!/usr/bin/env python3
"""
《惨剧轮回（Tragedy Looper）》基础盒原版素材确定性同步与 WebP 压缩脚本。

功能说明：
1. 只读读取外部参考目录（默认 D:/LX/tregecy/asset/classified_v2），绝不修改源目录。
2. 基于经人工与视觉核验的精确映射表（已修正旧仓行动卡 #3 起整体错位 1 格的 Bug），
   将基础盒所需的 18 名 NPC 角色卡面、34 张行动卡面、4 张行动卡背、6 张版图与 12 枚唯一 Token
   按统一尺寸与参数转换为轻量清晰的 WebP，输出至 apps/web/public/assets/。
3. 同步生成强类型静态清单 packages/content/src/asset-manifest.json，供前端静态加载
   （严禁将该清单塞入动态对局状态）。

用法：
  python -X utf8 scripts/sync-assets.py
  python -X utf8 scripts/sync-assets.py --source "D:/LX/tregecy/asset/classified_v2"
"""

from __future__ import annotations

import argparse
import hashlib
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from PIL import Image

DEFAULT_SOURCE_ROOT = Path(r"D:/LX/tregecy/asset/classified_v2")
REPO_ROOT = Path(__file__).resolve().parent.parent
PUBLIC_ASSETS_DIR = REPO_ROOT / "apps" / "web" / "public" / "assets"
MANIFEST_OUTPUT = REPO_ROOT / "packages" / "content" / "src" / "asset-manifest.json"


@dataclass(frozen=True)
class AssetSpec:
    category: str
    asset_id: str
    label_zh: str
    label_en: str
    source_rel: str
    output_rel: str
    max_width: int
    quality: int
    extra: dict[str, Any]


# 基础盒 18 名 NPC 角色卡面（经视觉逐张核验，已排除 13 名扩充角色）
BASE_CHARACTER_SPECS: list[AssetSpec] = [
    AssetSpec("character", "boy_student", "男学生", "Boy Student", "角色卡面/6_第11页-99.PNG", "characters/boy_student.webp", 440, 82, {"edition": "base"}),
    AssetSpec("character", "girl_student", "女学生", "Girl Student", "角色卡面/6_第13页-110.PNG", "characters/girl_student.webp", 440, 82, {"edition": "base"}),
    AssetSpec("character", "rich_mans_daughter", "大小姐", "Rich Man's Daughter", "角色卡面/6_第14页-121.PNG", "characters/rich_mans_daughter.webp", 440, 82, {"edition": "base"}),
    AssetSpec("character", "class_rep", "班长", "Class Rep", "角色卡面/6_第12页-100.PNG", "characters/class_rep.webp", 440, 82, {"edition": "base"}),
    AssetSpec("character", "mystery_boy", "意外因素", "Mystery Boy", "角色卡面/6_第12页-101.PNG", "characters/mystery_boy.webp", 440, 82, {"edition": "base"}),
    AssetSpec("character", "shrine_maiden", "巫女", "Shrine Maiden", "角色卡面/6_第14页-124.PNG", "characters/shrine_maiden.webp", 440, 82, {"edition": "base"}),
    AssetSpec("character", "alien", "异世界人", "Alien", "角色卡面/6_第12页-102.PNG", "characters/alien.webp", 440, 82, {"edition": "base"}),
    AssetSpec("character", "godly_being", "神格", "Godly Being", "角色卡面/6_第12页-103.PNG", "characters/godly_being.webp", 440, 82, {"edition": "base"}),
    AssetSpec("character", "police_officer", "刑警", "Police Officer", "角色卡面/6_第14页-125.PNG", "characters/police_officer.webp", 440, 82, {"edition": "base"}),
    AssetSpec("character", "office_worker", "上班族", "Office Worker", "角色卡面/6_第14页-126.PNG", "characters/office_worker.webp", 440, 82, {"edition": "base"}),
    AssetSpec("character", "informer", "情报贩子", "Informer", "角色卡面/6_第15页-127.PNG", "characters/informer.webp", 440, 82, {"edition": "base"}),
    AssetSpec("character", "pop_idol", "偶像", "Pop Idol", "角色卡面/6_第12页-104.PNG", "characters/pop_idol.webp", 440, 82, {"edition": "base"}),
    AssetSpec("character", "journalist", "媒体记者", "Journalist", "角色卡面/6_第12页-105.PNG", "characters/journalist.webp", 440, 82, {"edition": "base"}),
    AssetSpec("character", "boss", "大人物", "Boss", "角色卡面/6_第12页-106.PNG", "characters/boss.webp", 440, 82, {"edition": "base"}),
    AssetSpec("character", "doctor", "医生", "Doctor", "角色卡面/6_第15页-128.PNG", "characters/doctor.webp", 440, 82, {"edition": "base"}),
    AssetSpec("character", "patient", "入院患者", "Patient", "角色卡面/6_第15页-129.PNG", "characters/patient.webp", 440, 82, {"edition": "base"}),
    AssetSpec("character", "nurse", "护士", "Nurse", "角色卡面/6_第12页-107.PNG", "characters/nurse.webp", 440, 82, {"edition": "base"}),
    AssetSpec("character", "henchman", "手下", "Henchman", "角色卡面/6_第12页-108.PNG", "characters/henchman.webp", 440, 82, {"edition": "base"}),
]

# 34 张行动卡面（10 张剧作家 + 3 副 × 8 张主角；逐张视觉核对，已修复旧仓 #3 起错位 1 格问题）
ACTION_CARD_SPECS: list[AssetSpec] = [
    # 剧作家（10 张）
    AssetSpec("action_card", "mm_paranoia_plus_1_a", "不安+1（#1）", "Paranoia +1 (#1)", "行动卡面/6_第1页-1.PNG", "cards/mastermind/paranoia_plus_1_a.webp", 300, 82, {"deckId": "mastermind", "cardKind": "paranoia_plus_1", "oncePerLoop": False}),
    AssetSpec("action_card", "mm_move_diagonal", "移动×", "Movement - Diagonal", "行动卡面/6_第1页-2.PNG", "cards/mastermind/move_diagonal.webp", 300, 82, {"deckId": "mastermind", "cardKind": "move_diagonal", "oncePerLoop": True}),
    AssetSpec("action_card", "mm_paranoia_plus_1_b", "不安+1（#2）", "Paranoia +1 (#2)", "行动卡面/6_第1页-3.PNG", "cards/mastermind/paranoia_plus_1_b.webp", 300, 82, {"deckId": "mastermind", "cardKind": "paranoia_plus_1", "oncePerLoop": False}),
    AssetSpec("action_card", "mm_paranoia_minus_1", "不安-1", "Paranoia -1", "行动卡面/6_第1页-4.PNG", "cards/mastermind/paranoia_minus_1.webp", 300, 82, {"deckId": "mastermind", "cardKind": "paranoia_minus_1", "oncePerLoop": False}),
    AssetSpec("action_card", "mm_forbid_paranoia", "不安禁止", "Forbid Paranoia", "行动卡面/6_第1页-5.PNG", "cards/mastermind/forbid_paranoia.webp", 300, 82, {"deckId": "mastermind", "cardKind": "forbid_paranoia", "oncePerLoop": False}),
    AssetSpec("action_card", "mm_forbid_goodwill", "友好禁止", "Forbid Goodwill", "行动卡面/6_第1页-6.PNG", "cards/mastermind/forbid_goodwill.webp", 300, 82, {"deckId": "mastermind", "cardKind": "forbid_goodwill", "oncePerLoop": False}),
    AssetSpec("action_card", "mm_intrigue_plus_1", "阴谋+1", "Intrigue +1", "行动卡面/6_第1页-7.PNG", "cards/mastermind/intrigue_plus_1.webp", 300, 82, {"deckId": "mastermind", "cardKind": "intrigue_plus_1", "oncePerLoop": False}),
    AssetSpec("action_card", "mm_intrigue_plus_2", "阴谋+2", "Intrigue +2", "行动卡面/6_第1页-8.PNG", "cards/mastermind/intrigue_plus_2.webp", 300, 82, {"deckId": "mastermind", "cardKind": "intrigue_plus_2", "oncePerLoop": True}),
    AssetSpec("action_card", "mm_move_vertical", "移动↕", "Movement - Vertical", "行动卡面/6_第1页-9.PNG", "cards/mastermind/move_vertical.webp", 300, 82, {"deckId": "mastermind", "cardKind": "move_vertical", "oncePerLoop": False}),
    AssetSpec("action_card", "mm_move_horizontal", "移动↔", "Movement - Horizontal", "行动卡面/6_第2页-10.PNG", "cards/mastermind/move_horizontal.webp", 300, 82, {"deckId": "mastermind", "cardKind": "move_horizontal", "oncePerLoop": False}),
    # 主角牌组 deck_0（蓝 / Time Leap，8 张）
    AssetSpec("action_card", "deck0_paranoia_plus_1", "不安+1", "Paranoia +1", "行动卡面/6_第2页-11.PNG", "cards/deck_0/paranoia_plus_1.webp", 300, 82, {"deckId": "deck_0", "theme": "blue", "cardKind": "paranoia_plus_1", "oncePerLoop": False}),
    AssetSpec("action_card", "deck0_paranoia_minus_1", "不安-1", "Paranoia -1", "行动卡面/6_第2页-12.PNG", "cards/deck_0/paranoia_minus_1.webp", 300, 82, {"deckId": "deck_0", "theme": "blue", "cardKind": "paranoia_minus_1", "oncePerLoop": True}),
    AssetSpec("action_card", "deck0_goodwill_plus_1", "友好+1", "Goodwill +1", "行动卡面/6_第2页-13.PNG", "cards/deck_0/goodwill_plus_1.webp", 300, 82, {"deckId": "deck_0", "theme": "blue", "cardKind": "goodwill_plus_1", "oncePerLoop": False}),
    AssetSpec("action_card", "deck0_goodwill_plus_2", "友好+2", "Goodwill +2", "行动卡面/6_第2页-14.PNG", "cards/deck_0/goodwill_plus_2.webp", 300, 82, {"deckId": "deck_0", "theme": "blue", "cardKind": "goodwill_plus_2", "oncePerLoop": True}),
    AssetSpec("action_card", "deck0_forbid_intrigue", "阴谋禁止", "Forbid Intrigue", "行动卡面/6_第2页-15.PNG", "cards/deck_0/forbid_intrigue.webp", 300, 82, {"deckId": "deck_0", "theme": "blue", "cardKind": "forbid_intrigue", "oncePerLoop": False}),
    AssetSpec("action_card", "deck0_move_vertical", "移动↕", "Movement - Vertical", "行动卡面/6_第2页-16.PNG", "cards/deck_0/move_vertical.webp", 300, 82, {"deckId": "deck_0", "theme": "blue", "cardKind": "move_vertical", "oncePerLoop": False}),
    AssetSpec("action_card", "deck0_move_horizontal", "移动↔", "Movement - Horizontal", "行动卡面/6_第2页-17.PNG", "cards/deck_0/move_horizontal.webp", 300, 82, {"deckId": "deck_0", "theme": "blue", "cardKind": "move_horizontal", "oncePerLoop": False}),
    AssetSpec("action_card", "deck0_forbid_movement", "移动禁止", "Forbid Movement", "行动卡面/6_第2页-18.PNG", "cards/deck_0/forbid_movement.webp", 300, 82, {"deckId": "deck_0", "theme": "blue", "cardKind": "forbid_movement", "oncePerLoop": True}),
    # 主角牌组 deck_1（橙 / 时钟，8 张）
    AssetSpec("action_card", "deck1_paranoia_plus_1", "不安+1", "Paranoia +1", "行动卡面/6_第3页-19.PNG", "cards/deck_1/paranoia_plus_1.webp", 300, 82, {"deckId": "deck_1", "theme": "orange", "cardKind": "paranoia_plus_1", "oncePerLoop": False}),
    AssetSpec("action_card", "deck1_paranoia_minus_1", "不安-1", "Paranoia -1", "行动卡面/6_第3页-20.PNG", "cards/deck_1/paranoia_minus_1.webp", 300, 82, {"deckId": "deck_1", "theme": "orange", "cardKind": "paranoia_minus_1", "oncePerLoop": True}),
    AssetSpec("action_card", "deck1_goodwill_plus_1", "友好+1", "Goodwill +1", "行动卡面/6_第3页-21.PNG", "cards/deck_1/goodwill_plus_1.webp", 300, 82, {"deckId": "deck_1", "theme": "orange", "cardKind": "goodwill_plus_1", "oncePerLoop": False}),
    AssetSpec("action_card", "deck1_goodwill_plus_2", "友好+2", "Goodwill +2", "行动卡面/6_第3页-22.PNG", "cards/deck_1/goodwill_plus_2.webp", 300, 82, {"deckId": "deck_1", "theme": "orange", "cardKind": "goodwill_plus_2", "oncePerLoop": True}),
    AssetSpec("action_card", "deck1_forbid_intrigue", "阴谋禁止", "Forbid Intrigue", "行动卡面/6_第3页-23.PNG", "cards/deck_1/forbid_intrigue.webp", 300, 82, {"deckId": "deck_1", "theme": "orange", "cardKind": "forbid_intrigue", "oncePerLoop": False}),
    AssetSpec("action_card", "deck1_move_vertical", "移动↕", "Movement - Vertical", "行动卡面/6_第3页-24.PNG", "cards/deck_1/move_vertical.webp", 300, 82, {"deckId": "deck_1", "theme": "orange", "cardKind": "move_vertical", "oncePerLoop": False}),
    AssetSpec("action_card", "deck1_move_horizontal", "移动↔", "Movement - Horizontal", "行动卡面/6_第3页-25.PNG", "cards/deck_1/move_horizontal.webp", 300, 82, {"deckId": "deck_1", "theme": "orange", "cardKind": "move_horizontal", "oncePerLoop": False}),
    AssetSpec("action_card", "deck1_forbid_movement", "移动禁止", "Forbid Movement", "行动卡面/6_第3页-26.PNG", "cards/deck_1/forbid_movement.webp", 300, 82, {"deckId": "deck_1", "theme": "orange", "cardKind": "forbid_movement", "oncePerLoop": True}),
    # 主角牌组 deck_2（绿 / DIARY，8 张）
    AssetSpec("action_card", "deck2_paranoia_plus_1", "不安+1", "Paranoia +1", "行动卡面/6_第3页-27.PNG", "cards/deck_2/paranoia_plus_1.webp", 300, 82, {"deckId": "deck_2", "theme": "green", "cardKind": "paranoia_plus_1", "oncePerLoop": False}),
    AssetSpec("action_card", "deck2_paranoia_minus_1", "不安-1", "Paranoia -1", "行动卡面/6_第4页-28.PNG", "cards/deck_2/paranoia_minus_1.webp", 300, 82, {"deckId": "deck_2", "theme": "green", "cardKind": "paranoia_minus_1", "oncePerLoop": True}),
    AssetSpec("action_card", "deck2_goodwill_plus_1", "友好+1", "Goodwill +1", "行动卡面/6_第4页-29.PNG", "cards/deck_2/goodwill_plus_1.webp", 300, 82, {"deckId": "deck_2", "theme": "green", "cardKind": "goodwill_plus_1", "oncePerLoop": False}),
    AssetSpec("action_card", "deck2_goodwill_plus_2", "友好+2", "Goodwill +2", "行动卡面/6_第4页-30.PNG", "cards/deck_2/goodwill_plus_2.webp", 300, 82, {"deckId": "deck_2", "theme": "green", "cardKind": "goodwill_plus_2", "oncePerLoop": True}),
    AssetSpec("action_card", "deck2_forbid_intrigue", "阴谋禁止", "Forbid Intrigue", "行动卡面/6_第4页-31.PNG", "cards/deck_2/forbid_intrigue.webp", 300, 82, {"deckId": "deck_2", "theme": "green", "cardKind": "forbid_intrigue", "oncePerLoop": False}),
    AssetSpec("action_card", "deck2_move_vertical", "移动↕", "Movement - Vertical", "行动卡面/6_第4页-32.PNG", "cards/deck_2/move_vertical.webp", 300, 82, {"deckId": "deck_2", "theme": "green", "cardKind": "move_vertical", "oncePerLoop": False}),
    AssetSpec("action_card", "deck2_move_horizontal", "移动↔", "Movement - Horizontal", "行动卡面/6_第4页-33.PNG", "cards/deck_2/move_horizontal.webp", 300, 82, {"deckId": "deck_2", "theme": "green", "cardKind": "move_horizontal", "oncePerLoop": False}),
    AssetSpec("action_card", "deck2_forbid_movement", "移动禁止", "Forbid Movement", "行动卡面/6_第4页-34.PNG", "cards/deck_2/forbid_movement.webp", 300, 82, {"deckId": "deck_2", "theme": "green", "cardKind": "forbid_movement", "oncePerLoop": True}),
]

# 4 张行动卡背（1 剧作家 + 3 主角牌组）
CARD_BACK_SPECS: list[AssetSpec] = [
    AssetSpec("card_back", "back_mastermind", "剧作家卡背", "Mastermind Card Back", "卡背/7_第1页-1.PNG", "backs/mastermind.webp", 300, 82, {"deckId": "mastermind"}),
    AssetSpec("card_back", "back_deck_0", "主角蓝卡背", "Protagonist Blue Back", "卡背/7_第2页-2.PNG", "backs/deck_0_blue.webp", 300, 82, {"deckId": "deck_0", "theme": "blue"}),
    AssetSpec("card_back", "back_deck_1", "主角橙卡背", "Protagonist Orange Back", "卡背/7_第3页-3.PNG", "backs/deck_1_orange.webp", 300, 82, {"deckId": "deck_1", "theme": "orange"}),
    AssetSpec("card_back", "back_deck_2", "主角绿卡背", "Protagonist Green Back", "卡背/7_第3页-4.PNG", "backs/deck_2_green.webp", 300, 82, {"deckId": "deck_2", "theme": "green"}),
]

# 6 张版图（4 块 2×2 地点象限 + 2 块数据追踪板）
BOARD_SPECS: list[AssetSpec] = [
    AssetSpec("board", "board_hospital", "医院版图", "Hospital Quadrant", "牌垫/1_第1页-1.PNG", "board/hospital.webp", 960, 80, {"locationId": "hospital", "quadrant": [0, 0]}),
    AssetSpec("board", "board_shrine", "神社版图", "Shrine Quadrant", "牌垫/1_第2页-2.PNG", "board/shrine.webp", 960, 80, {"locationId": "shrine", "quadrant": [1, 0]}),
    AssetSpec("board", "board_city", "都市版图", "City Quadrant", "牌垫/1_第3页-3.PNG", "board/city.webp", 960, 80, {"locationId": "city", "quadrant": [0, 1]}),
    AssetSpec("board", "board_school", "学校版图", "School Quadrant", "牌垫/1_第4页-4.PNG", "board/school.webp", 960, 80, {"locationId": "school", "quadrant": [1, 1]}),
    AssetSpec("board", "databoard_top", "数据板（上半）", "Data Board Top", "牌垫/4_第1页-1.PNG", "board/databoard_top.webp", 591, 80, {"part": "top"}),
    AssetSpec("board", "databoard_bottom", "数据板（下半）", "Data Board Bottom", "牌垫/4_第1页-2.PNG", "board/databoard_bottom.webp", 591, 80, {"part": "bottom"}),
]

# 12 枚唯一 Token（已去重与 8_第1页-1 图案完全重复的 8_第1页-13）
TOKEN_SPECS: list[AssetSpec] = [
    AssetSpec("token", "token_turf", "领地标记", "Turf Marker", "token/8_第1页-1.PNG", "tokens/turf.webp", 160, 85, {}),
    AssetSpec("token", "token_guard", "守护标记", "Guard / Extra Marker", "token/8_第1页-2.PNG", "tokens/guard.webp", 160, 85, {}),
    AssetSpec("token", "token_day", "日期标记", "Day Marker", "token/8_第1页-3.PNG", "tokens/day.webp", 160, 85, {}),
    AssetSpec("token", "token_ex_gauge", "EX 计量槽标记", "EX Gauge Marker", "token/8_第1页-4.PNG", "tokens/ex_gauge.webp", 160, 85, {}),
    AssetSpec("token", "token_loop", "轮回标记", "Loop Marker", "token/8_第1页-5.PNG", "tokens/loop.webp", 160, 85, {}),
    AssetSpec("token", "token_incident", "事件/死亡标记", "Incident / Corpse Marker", "token/8_第1页-6.PNG", "tokens/incident.webp", 160, 85, {}),
    AssetSpec("token", "token_goodwill_3", "友好 ×3", "Goodwill x3", "token/8_第1页-7.PNG", "tokens/goodwill_x3.webp", 160, 85, {"counter": "goodwill", "value": 3}),
    AssetSpec("token", "token_goodwill_1", "友好 ×1", "Goodwill x1", "token/8_第1页-8.PNG", "tokens/goodwill_x1.webp", 160, 85, {"counter": "goodwill", "value": 1}),
    AssetSpec("token", "token_paranoia_3", "不安 ×3", "Paranoia x3", "token/8_第1页-9.PNG", "tokens/paranoia_x3.webp", 160, 85, {"counter": "paranoia", "value": 3}),
    AssetSpec("token", "token_paranoia_1", "不安 ×1", "Paranoia x1", "token/8_第1页-10.PNG", "tokens/paranoia_x1.webp", 160, 85, {"counter": "paranoia", "value": 1}),
    AssetSpec("token", "token_intrigue_3", "阴谋 ×3", "Intrigue x3", "token/8_第1页-11.PNG", "tokens/intrigue_x3.webp", 160, 85, {"counter": "intrigue", "value": 3}),
    AssetSpec("token", "token_intrigue_1", "阴谋 ×1", "Intrigue x1", "token/8_第1页-12.PNG", "tokens/intrigue_x1.webp", 160, 85, {"counter": "intrigue", "value": 1}),
]

ALL_SPECS: list[AssetSpec] = (
    BASE_CHARACTER_SPECS
    + ACTION_CARD_SPECS
    + CARD_BACK_SPECS
    + BOARD_SPECS
    + TOKEN_SPECS
)


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def convert_to_webp(src: Path, dst: Path, max_width: int, quality: int) -> tuple[int, int, int, int]:
    dst.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(src) as img:
        orig_w, orig_h = img.size
        has_alpha = img.mode in ("RGBA", "LA") or ("transparency" in img.info)
        work = img.convert("RGBA" if has_alpha else "RGB")
        if orig_w > max_width:
            target_h = round(orig_h * (max_width / orig_w))
            work = work.resize((max_width, target_h), Image.Resampling.LANCZOS)
        out_w, out_h = work.size
        work.save(dst, format="WEBP", quality=quality, method=6)
    return orig_w, orig_h, out_w, out_h


def sync_assets(source_root: Path) -> dict[str, Any]:
    if not source_root.is_dir():
        raise FileNotFoundError(f"参考素材目录不存在: {source_root}")

    entries: list[dict[str, Any]] = []
    category_stats: dict[str, dict[str, int]] = {}
    total_src_bytes = 0
    total_out_bytes = 0

    for spec in ALL_SPECS:
        src = source_root / spec.source_rel
        if not src.is_file():
            raise FileNotFoundError(f"缺少预期源文件 [{spec.asset_id}]: {src}")

        dst = PUBLIC_ASSETS_DIR / spec.output_rel
        src_bytes = src.stat().st_size
        orig_w, orig_h, out_w, out_h = convert_to_webp(src, dst, spec.max_width, spec.quality)
        out_bytes = dst.stat().st_size

        total_src_bytes += src_bytes
        total_out_bytes += out_bytes

        cat_stat = category_stats.setdefault(
            spec.category,
            {"count": 0, "sourceBytes": 0, "outputBytes": 0},
        )
        cat_stat["count"] += 1
        cat_stat["sourceBytes"] += src_bytes
        cat_stat["outputBytes"] += out_bytes

        entries.append(
            {
                "id": spec.asset_id,
                "category": spec.category,
                "labelZh": spec.label_zh,
                "labelEn": spec.label_en,
                "publicPath": f"/assets/{spec.output_rel}",
                "width": out_w,
                "height": out_h,
                "sourceWidth": orig_w,
                "sourceHeight": orig_h,
                "sourceBytes": src_bytes,
                "outputBytes": out_bytes,
                "sourceSha256": sha256_file(src)[:16],
                **spec.extra,
            }
        )

    manifest = {
        "schemaVersion": "1.0.0",
        "scope": "base-box",
        "stats": {
            "totalAssets": len(entries),
            "sourceBytes": total_src_bytes,
            "outputBytes": total_out_bytes,
            "compressionRatio": round(total_out_bytes / total_src_bytes, 4) if total_src_bytes else 0,
            "byCategory": category_stats,
        },
        "assets": entries,
    }

    MANIFEST_OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST_OUTPUT.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return manifest


def main() -> None:
    parser = argparse.ArgumentParser(description="确定性转换惨剧轮回基础盒素材为轻量 WebP")
    parser.add_argument(
        "--source",
        type=Path,
        default=DEFAULT_SOURCE_ROOT,
        help="只读源目录路径（默认 D:/LX/tregecy/asset/classified_v2）",
    )
    args = parser.parse_args()
    manifest = sync_assets(args.source)
    stats = manifest["stats"]
    src_mb = stats["sourceBytes"] / (1024 * 1024)
    out_mb = stats["outputBytes"] / (1024 * 1024)
    saved_pct = (1.0 - stats["compressionRatio"]) * 100
    print(
        f"[sync-assets] 完成 {stats['totalAssets']} 项基础盒素材转换："
        f"{src_mb:.2f} MB -> {out_mb:.2f} MB（节省 {saved_pct:.1f}%）"
    )
    for cat, st in stats["byCategory"].items():
        print(
            f"  - {cat:12s}: {st['count']:2d} 项 | "
            f"{st['sourceBytes']/1024/1024:5.2f} MB -> {st['outputBytes']/1024/1024:5.2f} MB"
        )


if __name__ == "__main__":
    main()
