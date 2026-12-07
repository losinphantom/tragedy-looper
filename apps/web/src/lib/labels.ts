import type {
  AbilityTiming, CharacterTrait, DayPhase, DeckId, GameMode, GoodwillRefusalKind, IncidentOutcome, LocationId, RoleId,
  TableTalkMode, TokenKind, ViewerSeatId,
} from '@tragedy-looper/shared';

/** 每日 9 步阶段中文标签（原书 p.19–26） */
export const PHASE_LABELS: Readonly<Record<DayPhase, { readonly short: string; readonly full: string }>> = {
  day_start: { short: '晨间', full: '① 晨间' },
  mastermind_play: { short: '剧作家盖牌', full: '② 剧作家暗置行动牌' },
  protagonists_play: { short: '主角盖牌', full: '③ 主角暗置行动牌' },
  card_resolve: { short: '翻牌结算', full: '④ 翻牌并按优先级结算' },
  mastermind_abilities: { short: '剧作家能力', full: '⑤ 剧作家能力阶段' },
  goodwill_abilities: { short: '好感能力', full: '⑥ 领袖发动好感能力' },
  incidents: { short: '事件', full: '⑦ 事件结算' },
  switch_leader: { short: '换领袖', full: '⑧ 切换领袖' },
  day_end: { short: '夜间', full: '⑨ 夜间' },
};

export const SEAT_LABELS: Readonly<Record<ViewerSeatId, string>> = {
  mastermind: '剧作家',
  protagonist_1: '主角 一',
  protagonist_2: '主角 二',
  protagonist_3: '主角 三',
  spectator: '观战',
};

export interface DeckMeta {
  readonly label: string;
  readonly short: string;
  /** CSS 自定义属性名中的阵营色键 */
  readonly tone: 'crimson' | 'blue' | 'orange' | 'green';
  readonly backAssetId: string;
}

export const DECK_META: Readonly<Record<DeckId, DeckMeta>> = {
  mastermind: { label: '剧作家牌组', short: '剧', tone: 'crimson', backAssetId: 'back_mastermind' },
  deck_0: { label: '蓝色主角牌组', short: '蓝', tone: 'blue', backAssetId: 'back_deck_0' },
  deck_1: { label: '橙色主角牌组', short: '橙', tone: 'orange', backAssetId: 'back_deck_1' },
  deck_2: { label: '绿色主角牌组', short: '绿', tone: 'green', backAssetId: 'back_deck_2' },
};

export const MODE_LABELS: Readonly<Record<GameMode, string>> = {
  auto: 'AUTO',
  manual: 'MANUAL',
};

export const MODE_DESCRIPTIONS: Readonly<Record<GameMode, string>> = {
  auto: '全自动规则引擎：严格执行每日 9 步、优先级结算与事件判定',
  manual: '人工主持桌：剧作家口头裁判，统一翻牌、拖拽挪人、悬浮微调',
};

export const TABLE_TALK_LABELS: Readonly<Record<TableTalkMode, string>> = {
  open: '全程可讨论',
  time_spiral_only: '仅轮回间隙讨论',
};

export const INCIDENT_OUTCOME_LABELS: Readonly<Record<IncidentOutcome, string>> = {
  not_triggered: '未触发',
  occurred_no_effect: '无效果',
  resolved: '已生效',
};

export const LOOP_OUTCOME_LABELS: Readonly<Record<string, string>> = {
  protagonists_win: '主角存活至轮回结束',
  protagonists_killed: '主角死亡败北',
  rule_loss: '触发规则败北',
};

export const TOKEN_LABELS: Readonly<Record<TokenKind, string>> = {
  paranoia: '不安',
  goodwill: '好感',
  intrigue: '阴谋',
};

/** 推理矩阵列头使用的 2 字身份简称 */
export const ROLE_SHORT: Readonly<Record<RoleId, string>> = {
  person: '路人',
  key_person: '关键',
  killer: '杀手',
  brain: '黑手',
  cultist: '邪教',
  serial_killer: '连环',
  conspiracy_theorist: '误导',
  curmudgeon: '顽固',
  friend: '挚友',
  time_traveler: '时旅',
  witch: '女巫',
  lover: '恋人',
  loved_one: '病娇',
  factor: '因子',
};

export const LOCATION_NAMES: Readonly<Record<LocationId, string>> = {
  hospital: '医院',
  shrine: '神社',
  city: '都市',
  school: '学校',
};

export const MATCH_STATUS_LABELS: Readonly<Record<string, string>> = {
  playing: '进行中',
  time_spiral: '轮回间隙',
  final_guess: '最终推理',
  protagonists_win: '主角胜利',
  mastermind_win: '剧作家胜利',
};

/** 能力 / 剧情规则触发时机 */
export const TIMING_LABELS: Readonly<Record<AbilityTiming, string>> = {
  always: '常驻',
  loop_start: '轮回开始',
  day_start: '晨间',
  card_resolve: '行动牌结算',
  mastermind_ability: '剧作家能力阶段',
  goodwill_ability: '好感能力阶段',
  incident: '事件阶段',
  day_end: '夜间',
  last_day_end: '最终日夜间',
  loop_end: '轮回结束',
};

export const TRAIT_LABELS: Readonly<Record<CharacterTrait, string>> = {
  student: '学生',
  boy: '少年',
  girl: '少女',
  adult: '大人',
  man: '男性',
  woman: '女性',
};

/** 身份的好感拒绝徽章（none 不显示） */
export const REFUSAL_LABELS: Readonly<Record<GoodwillRefusalKind, string | undefined>> = {
  none: undefined,
  optional: '友好无视',
  mandatory: '绝对友好无视',
};
