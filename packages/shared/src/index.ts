/** 四个固定地点 ID（严格对应原版 2×2 十字棋盘） */
export type LocationId = 'hospital' | 'shrine' | 'city' | 'school';

/** 地点在 2×2 棋盘中的网格坐标（左上医院、右上神社、左下都市、右下学校） */
export interface GridCoord {
  readonly col: 0 | 1;
  readonly row: 0 | 1;
}

export interface LocationMeta {
  readonly id: LocationId;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly coord: GridCoord;
}

/** 经原版 44 页规则书 p.4 核定的 2×2 拓扑常量 */
export const LOCATIONS: readonly LocationMeta[] = [
  { id: 'hospital', nameZh: '医院', nameEn: 'Hospital', coord: { col: 0, row: 0 } },
  { id: 'shrine', nameZh: '神社', nameEn: 'Shrine', coord: { col: 1, row: 0 } },
  { id: 'city', nameZh: '都市', nameEn: 'City', coord: { col: 0, row: 1 } },
  { id: 'school', nameZh: '学校', nameEn: 'School', coord: { col: 1, row: 1 } },
] as const;

/** 同核双模：全自动规则引擎 / 轻量人工主持联机桌 */
export type GameMode = 'auto' | 'manual';

/** 表台交流策略：全程自由讨论 / 仅限轮回间隙 Time Spiral 讨论 */
export type TableTalkMode = 'open' | 'time_spiral_only';

/** 玩家支持人数（原书 p.41 统一底层 1 剧作家 + 3 主角牌组模型） */
export type PlayerCount = 2 | 3 | 4;

/** 底层固定行动牌组 ID（与真实玩家座位解耦） */
export type ProtagonistDeckId = 'deck_0' | 'deck_1' | 'deck_2';
export type DeckId = 'mastermind' | ProtagonistDeckId;

export const PROTAGONIST_DECK_IDS: readonly ProtagonistDeckId[] = [
  'deck_0',
  'deck_1',
  'deck_2',
] as const;

/** 房间座位与观察视角 ID */
export type ProtagonistSeatId = 'protagonist_1' | 'protagonist_2' | 'protagonist_3';
export type PlayerSeatId = 'mastermind' | ProtagonistSeatId;
export type ViewerSeatId = PlayerSeatId | 'spectator';

/** 每日 9 步流转阶段（原书 p.19-26） */
export type DayPhase =
  | 'day_start'
  | 'mastermind_play'
  | 'protagonists_play'
  | 'card_resolve'
  | 'mastermind_abilities'
  | 'goodwill_abilities'
  | 'incidents'
  | 'switch_leader'
  | 'day_end';

/** 事件日三态播报枚举（原书 p.25-26） */
export type IncidentOutcome = 'not_triggered' | 'occurred_no_effect' | 'resolved';

/** 败北原因分类（原书 p.24：严格区分主角死亡与规则败北） */
export type LossKind = 'protagonists_killed' | 'rule_loss';

/** 行动牌功能类别 */
export type ActionCardKind =
  | 'move_vertical'
  | 'move_horizontal'
  | 'move_diagonal'
  | 'forbid_movement'
  | 'paranoia_plus_1'
  | 'paranoia_minus_1'
  | 'forbid_paranoia'
  | 'goodwill_plus_1'
  | 'goodwill_plus_2'
  | 'forbid_goodwill'
  | 'intrigue_plus_1'
  | 'intrigue_plus_2'
  | 'forbid_intrigue';

/** 角色特征标签 */
export type CharacterTrait = 'student' | 'boy' | 'girl' | 'adult' | 'man' | 'woman';

/** 根据对局人数计算初始牌组归属表（原书 p.41） */
export function buildInitialDeckOwnership(
  playerCount: PlayerCount,
  leaderSeat: ProtagonistSeatId = 'protagonist_1',
): Record<DeckId, PlayerSeatId> {
  if (playerCount === 2) {
    return {
      mastermind: 'mastermind',
      deck_0: 'protagonist_1',
      deck_1: 'protagonist_1',
      deck_2: 'protagonist_1',
    };
  }
  if (playerCount === 3) {
    // 3 人局：当日领袖控 2 副，另一名主角控 1 副
    const secondary: ProtagonistSeatId =
      leaderSeat === 'protagonist_1' ? 'protagonist_2' : 'protagonist_1';
    return {
      mastermind: 'mastermind',
      deck_0: leaderSeat,
      deck_1: leaderSeat,
      deck_2: secondary,
    };
  }
  return {
    mastermind: 'mastermind',
    deck_0: 'protagonist_1',
    deck_1: 'protagonist_2',
    deck_2: 'protagonist_3',
  };
}
