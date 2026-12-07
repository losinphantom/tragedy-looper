import {
  buildInitialDeckOwnership,
  type DayPhase,
  type DeckId,
  type GameMode,
  type LocationId,
  type PlayerCount,
  type PlayerSeatId,
  type ProtagonistSeatId,
  type TableTalkMode,
  type ViewerSeatId,
} from '@tragedy-looper/shared';

/** 第 2 层：剧作家机密剧本状态（绝不可向主角或观众下发） */
export interface SecretScenarioState {
  readonly scriptId: string;
  readonly mainPlotId: string;
  readonly subplotIds: readonly string[];
  readonly hiddenRolesByCharacter: Readonly<Record<string, string>>;
  readonly incidentCulpritsByDay: Readonly<Record<number, string>>;
}

/** 第 3 层：跨轮回状态 */
export interface LoopState {
  readonly currentLoop: number;
  readonly maxLoops: number;
  readonly daysPerLoop: number;
  readonly revealedRoles: Readonly<Record<string, string>>;
  readonly exhaustedCardIds: readonly string[];
}

/** 第 4 层：当日结算状态 */
export interface DayState {
  readonly currentDay: number;
  readonly phase: DayPhase;
  readonly leaderSeat: ProtagonistSeatId;
  readonly deckOwnership: Readonly<Record<DeckId, PlayerSeatId>>;
  readonly locationIntrigue: Readonly<Record<LocationId, number>>;
}

/** 第 5 层：不可变审计与播报日志 */
export interface AuditLogEntry {
  readonly seq: number;
  readonly loop: number;
  readonly day: number;
  readonly visibility: 'public' | 'mastermind_only';
  readonly kind: 'system' | 'announcement' | 'gm_override';
  readonly message: string;
}

/** 权威对局状态（仅服务端持有；严禁包含静态素材清单） */
export interface EngineMatchState {
  readonly matchId: string;
  readonly mode: GameMode;
  readonly playerCount: PlayerCount;
  readonly tableTalk: TableTalkMode;
  readonly gmOverrideEnabled: boolean;
  readonly secretScenario: SecretScenarioState;
  readonly loopState: LoopState;
  readonly dayState: DayState;
  readonly auditLog: readonly AuditLogEntry[];
}

/** 经服务端 projectView 裁剪后的客户端安全视图 */
export interface ProjectedMatchView {
  readonly matchId: string;
  readonly viewerSeat: ViewerSeatId;
  readonly mode: GameMode;
  readonly playerCount: PlayerCount;
  readonly tableTalk: TableTalkMode;
  readonly gmOverrideEnabled: boolean;
  readonly secretScenario?: SecretScenarioState;
  readonly loopState: LoopState;
  readonly dayState: DayState;
  readonly auditLog: readonly AuditLogEntry[];
}

export type EngineAction =
  | {
      readonly type: 'toggle_gm_override';
      readonly actorSeat: PlayerSeatId;
      readonly enabled: boolean;
    }
  | {
      readonly type: 'advance_phase_placeholder';
      readonly actorSeat: PlayerSeatId;
    };

export interface ReduceResult {
  readonly nextState: EngineMatchState;
  readonly events: readonly AuditLogEntry[];
}

export interface CreateMatchOptions {
  readonly matchId: string;
  readonly mode: GameMode;
  readonly playerCount: PlayerCount;
  readonly tableTalk?: TableTalkMode;
  readonly secretScenario: SecretScenarioState;
  readonly maxLoops: number;
  readonly daysPerLoop: number;
}

/** 创建 Phase 0 基础权威状态骨架 */
export function createInitialMatchState(options: CreateMatchOptions): EngineMatchState {
  const leaderSeat: ProtagonistSeatId = 'protagonist_1';
  return {
    matchId: options.matchId,
    mode: options.mode,
    playerCount: options.playerCount,
    tableTalk: options.tableTalk ?? 'open',
    gmOverrideEnabled: false,
    secretScenario: options.secretScenario,
    loopState: {
      currentLoop: 1,
      maxLoops: options.maxLoops,
      daysPerLoop: options.daysPerLoop,
      revealedRoles: {},
      exhaustedCardIds: [],
    },
    dayState: {
      currentDay: 1,
      phase: 'day_start',
      leaderSeat,
      deckOwnership: buildInitialDeckOwnership(options.playerCount, leaderSeat),
      locationIntrigue: {
        hospital: 0,
        shrine: 0,
        city: 0,
        school: 0,
      },
    },
    auditLog: [
      {
        seq: 1,
        loop: 1,
        day: 1,
        visibility: 'public',
        kind: 'system',
        message: `对局已创建（模式：${options.mode}，人数：${options.playerCount} 人）。`,
      },
    ],
  };
}

/** 预留给联机校验与未来 AI 接入的合法动作枚举入口 */
export function getLegalActions(state: EngineMatchState, seat: ViewerSeatId): readonly EngineAction['type'][] {
  if (seat === 'mastermind') {
    return ['toggle_gm_override', 'advance_phase_placeholder'];
  }
  return [];
}

/** 纯函数状态转移入口（Phase 1 将在此接入完整 Auto/Manual 规则管线） */
export function reduce(state: EngineMatchState, action: EngineAction): ReduceResult {
  if (action.type === 'toggle_gm_override') {
    if (action.actorSeat !== 'mastermind') {
      throw new Error('仅剧作家可切换 GM 手动修正模式');
    }
    const entry: AuditLogEntry = {
      seq: state.auditLog.length + 1,
      loop: state.loopState.currentLoop,
      day: state.dayState.currentDay,
      visibility: 'public',
      kind: 'gm_override',
      message: action.enabled ? '剧作家已开启 GM 手动修正模式。' : '剧作家已关闭 GM 手动修正模式。',
    };
    return {
      nextState: {
        ...state,
        gmOverrideEnabled: action.enabled,
        auditLog: [...state.auditLog, entry],
      },
      events: [entry],
    };
  }

  return { nextState: state, events: [] };
}

/** 服务端严格视角裁剪：主角与观众视图中物理移除机密剧本与私有日志 */
export function projectView(state: EngineMatchState, viewerSeat: ViewerSeatId): ProjectedMatchView {
  const isMastermind = viewerSeat === 'mastermind';
  return {
    matchId: state.matchId,
    viewerSeat,
    mode: state.mode,
    playerCount: state.playerCount,
    tableTalk: state.tableTalk,
    gmOverrideEnabled: state.gmOverrideEnabled,
    ...(isMastermind ? { secretScenario: state.secretScenario } : {}),
    loopState: state.loopState,
    dayState: state.dayState,
    auditLog: isMastermind
      ? state.auditLog
      : state.auditLog.filter((entry) => entry.visibility === 'public'),
  };
}
