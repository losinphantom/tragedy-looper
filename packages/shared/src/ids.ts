/** 四个固定地点 ID（严格对应原版 2×2 十字棋盘） */
export const LOCATION_IDS = ['hospital', 'shrine', 'city', 'school'] as const;
export type LocationId = (typeof LOCATION_IDS)[number];

/** 基础盒 18 名 NPC 角色规范 ID（与 asset-manifest.json 1:1 对齐） */
export const CHARACTER_IDS = [
  'boy_student',
  'girl_student',
  'rich_mans_daughter',
  'class_rep',
  'mystery_boy',
  'shrine_maiden',
  'alien',
  'godly_being',
  'police_officer',
  'office_worker',
  'informer',
  'pop_idol',
  'journalist',
  'boss',
  'doctor',
  'patient',
  'nurse',
  'henchman',
] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];

/** 基础盒 34 张行动牌规范 ID（10 张剧作家牌 + 3 副 × 8 张主角牌，与 asset-manifest.json 1:1 对齐） */
export const ACTION_CARD_IDS = [
  'mm_paranoia_plus_1_a',
  'mm_paranoia_plus_1_b',
  'mm_paranoia_minus_1',
  'mm_forbid_paranoia',
  'mm_forbid_goodwill',
  'mm_intrigue_plus_1',
  'mm_intrigue_plus_2',
  'mm_move_vertical',
  'mm_move_horizontal',
  'mm_move_diagonal',
  'deck0_paranoia_plus_1',
  'deck0_paranoia_minus_1',
  'deck0_goodwill_plus_1',
  'deck0_goodwill_plus_2',
  'deck0_forbid_intrigue',
  'deck0_move_vertical',
  'deck0_move_horizontal',
  'deck0_forbid_movement',
  'deck1_paranoia_plus_1',
  'deck1_paranoia_minus_1',
  'deck1_goodwill_plus_1',
  'deck1_goodwill_plus_2',
  'deck1_forbid_intrigue',
  'deck1_move_vertical',
  'deck1_move_horizontal',
  'deck1_forbid_movement',
  'deck2_paranoia_plus_1',
  'deck2_paranoia_minus_1',
  'deck2_goodwill_plus_1',
  'deck2_goodwill_plus_2',
  'deck2_forbid_intrigue',
  'deck2_move_vertical',
  'deck2_move_horizontal',
  'deck2_forbid_movement',
] as const;
export type ActionCardId = (typeof ACTION_CARD_IDS)[number];

/** 基础盒 2 套官方剧集 ID */
export const TRAGEDY_SET_IDS = ['first_steps', 'basic_tragedy'] as const;
export type TragedySetId = (typeof TRAGEDY_SET_IDS)[number];

/** 基础盒去重后的 16 个主/支线剧情 ID */
export const PLOT_IDS = [
  // First Steps + Basic Tragedy 主线剧情（共 7 个去重）
  'murder_plan',
  'light_of_the_avenger',
  'a_place_to_protect',
  'the_sealed_item',
  'sign_with_me',
  'change_of_future',
  'giant_time_bomb',
  // First Steps + Basic Tragedy 支线剧情（共 9 个去重）
  'shadow_of_the_ripper',
  'an_unsettling_rumor',
  'a_hideous_script',
  'circle_of_friends',
  'a_love_affair',
  'the_hidden_freak',
  'paranoia_virus',
  'threads_of_fate',
  'unknown_factor_x',
] as const;
export type PlotId = (typeof PLOT_IDS)[number];

/** 基础盒 14 个去重身份 ID（含路人 person） */
export const ROLE_IDS = [
  'person',
  'key_person',
  'killer',
  'brain',
  'cultist',
  'serial_killer',
  'conspiracy_theorist',
  'curmudgeon',
  'friend',
  'time_traveler',
  'witch',
  'lover',
  'loved_one',
  'factor',
] as const;
export type RoleId = (typeof ROLE_IDS)[number];

/** 基础盒 9 个官方事件 ID */
export const INCIDENT_IDS = [
  'murder',
  'increasing_unease',
  'foul_evil',
  'suicide',
  'hospital_incident',
  'faraway_murder',
  'missing_person',
  'spreading',
  'butterfly_effect',
] as const;
export type IncidentId = (typeof INCIDENT_IDS)[number];

/** 基础盒 10 套官方剧本 ID */
export const SCRIPT_IDS = [
  'script_01_first_script',
  'script_02_prevailing_secrecy',
  'script_03_young_womens_battlefield',
  'script_04_lesser_of_two_evils',
  'script_05_the_secret_that_was_kept',
  'script_06_the_future_of_the_gods',
  'script_07_mirror_passcode',
  'script_08_those_with_antibodies',
  'script_09_prologue',
  'script_10_neverending_happy_and_sad_story',
] as const;
export type ScriptId = (typeof SCRIPT_IDS)[number];

const locationIdSet = new Set<string>(LOCATION_IDS);
const characterIdSet = new Set<string>(CHARACTER_IDS);
const actionCardIdSet = new Set<string>(ACTION_CARD_IDS);
const tragedySetIdSet = new Set<string>(TRAGEDY_SET_IDS);
const plotIdSet = new Set<string>(PLOT_IDS);
const roleIdSet = new Set<string>(ROLE_IDS);
const incidentIdSet = new Set<string>(INCIDENT_IDS);
const scriptIdSet = new Set<string>(SCRIPT_IDS);

export function isLocationId(value: unknown): value is LocationId {
  return typeof value === 'string' && locationIdSet.has(value);
}

export function isCharacterId(value: unknown): value is CharacterId {
  return typeof value === 'string' && characterIdSet.has(value);
}

export function isActionCardId(value: unknown): value is ActionCardId {
  return typeof value === 'string' && actionCardIdSet.has(value);
}

export function isTragedySetId(value: unknown): value is TragedySetId {
  return typeof value === 'string' && tragedySetIdSet.has(value);
}

export function isPlotId(value: unknown): value is PlotId {
  return typeof value === 'string' && plotIdSet.has(value);
}

export function isRoleId(value: unknown): value is RoleId {
  return typeof value === 'string' && roleIdSet.has(value);
}

export function isIncidentId(value: unknown): value is IncidentId {
  return typeof value === 'string' && incidentIdSet.has(value);
}

export function isScriptId(value: unknown): value is ScriptId {
  return typeof value === 'string' && scriptIdSet.has(value);
}
