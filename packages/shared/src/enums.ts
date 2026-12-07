/** 同核双模：全自动规则引擎 / 轻量人工主持联机桌 */
export const GAME_MODES = ['auto', 'manual'] as const;
export type GameMode = (typeof GAME_MODES)[number];

/** 表台交流策略：全程自由讨论 / 仅限轮回间隙 Time Spiral 讨论 */
export const TABLE_TALK_MODES = ['open', 'time_spiral_only'] as const;
export type TableTalkMode = (typeof TABLE_TALK_MODES)[number];

/** 玩家支持人数（原书 p.41 统一底层 1 剧作家 + 3 主角牌组模型） */
export const PLAYER_COUNTS = [2, 3, 4] as const;
export type PlayerCount = (typeof PLAYER_COUNTS)[number];

/** 底层固定行动牌组 ID（与真实玩家座位解耦） */
export const PROTAGONIST_DECK_IDS = ['deck_0', 'deck_1', 'deck_2'] as const;
export type ProtagonistDeckId = (typeof PROTAGONIST_DECK_IDS)[number];

export const DECK_IDS = ['mastermind', 'deck_0', 'deck_1', 'deck_2'] as const;
export type DeckId = (typeof DECK_IDS)[number];

/** 房间座位与观察视角 ID */
export const PROTAGONIST_SEAT_IDS = [
  'protagonist_1',
  'protagonist_2',
  'protagonist_3',
] as const;
export type ProtagonistSeatId = (typeof PROTAGONIST_SEAT_IDS)[number];

export const PLAYER_SEAT_IDS = [
  'mastermind',
  'protagonist_1',
  'protagonist_2',
  'protagonist_3',
] as const;
export type PlayerSeatId = (typeof PLAYER_SEAT_IDS)[number];

export const VIEWER_SEAT_IDS = [
  'mastermind',
  'protagonist_1',
  'protagonist_2',
  'protagonist_3',
  'spectator',
] as const;
export type ViewerSeatId = (typeof VIEWER_SEAT_IDS)[number];

/** 每日 9 步流转阶段（原书 p.19-26） */
export const DAY_PHASES = [
  'day_start',
  'mastermind_play',
  'protagonists_play',
  'card_resolve',
  'mastermind_abilities',
  'goodwill_abilities',
  'incidents',
  'switch_leader',
  'day_end',
] as const;
export type DayPhase = (typeof DAY_PHASES)[number];

/** 事件日三态播报枚举（原书 p.25-26） */
export const INCIDENT_OUTCOMES = [
  'not_triggered',
  'occurred_no_effect',
  'resolved',
] as const;
export type IncidentOutcome = (typeof INCIDENT_OUTCOMES)[number];

/** 败北原因分类（原书 p.24：严格区分主角死亡与规则败北） */
export const LOSS_KINDS = ['protagonists_killed', 'rule_loss'] as const;
export type LossKind = (typeof LOSS_KINDS)[number];

/** 行动牌功能类别 */
export const ACTION_CARD_KINDS = [
  'move_vertical',
  'move_horizontal',
  'move_diagonal',
  'forbid_movement',
  'paranoia_plus_1',
  'paranoia_minus_1',
  'forbid_paranoia',
  'goodwill_plus_1',
  'goodwill_plus_2',
  'forbid_goodwill',
  'intrigue_plus_1',
  'intrigue_plus_2',
  'forbid_intrigue',
] as const;
export type ActionCardKind = (typeof ACTION_CARD_KINDS)[number];

/** 角色特征标签（覆盖基础盒全部 18 张中文扫描卡面标签：学生/少年/少女/大人/男性/女性） */
export const CHARACTER_TRAITS = [
  'student',
  'boy',
  'girl',
  'adult',
  'man',
  'woman',
] as const;
export type CharacterTrait = (typeof CHARACTER_TRAITS)[number];

/** 角色/地点指示物种类 */
export const TOKEN_KINDS = ['paranoia', 'goodwill', 'intrigue'] as const;
export type TokenKind = (typeof TOKEN_KINDS)[number];

/** 身份的友好拒绝等级（无 / 可选拒绝 / 强制拒绝） */
export const GOODWILL_REFUSAL_KINDS = ['none', 'optional', 'mandatory'] as const;
export type GoodwillRefusalKind = (typeof GOODWILL_REFUSAL_KINDS)[number];

/** 能力与剧情规则触发时机 */
export const ABILITY_TIMINGS = [
  'always',
  'loop_start',
  'day_start',
  'card_resolve',
  'mastermind_ability',
  'goodwill_ability',
  'incident',
  'day_end',
  'last_day_end',
  'loop_end',
] as const;
export type AbilityTiming = (typeof ABILITY_TIMINGS)[number];

/** 对局全局运行状态 */
export const MATCH_STATUSES = [
  'playing',
  'time_spiral',
  'final_guess',
  'protagonists_win',
  'mastermind_win',
] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];

/** 行动牌合法落点目标类别 */
export const CARD_TARGET_KINDS = ['character', 'location', 'any'] as const;
export type CardTargetKind = (typeof CARD_TARGET_KINDS)[number];
