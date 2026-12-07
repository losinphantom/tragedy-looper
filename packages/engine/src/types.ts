import type {
  ActionCardId,
  ActionCardKind,
  CharacterId,
  DayPhase,
  DeckId,
  GameMode,
  GoodwillRefusalKind,
  IncidentId,
  IncidentOutcome,
  LocationId,
  LossKind,
  MatchStatus,
  PlayerCount,
  PlayerSeatId,
  PlotId,
  ProtagonistDeckId,
  ProtagonistSeatId,
  RoleId,
  ScriptId,
  TableTalkMode,
  TokenKind,
  TragedySetId,
  ViewerSeatId,
} from '@tragedy-looper/shared';

export type {
  ActionCardId,
  ActionCardKind,
  CharacterId,
  DayPhase,
  DeckId,
  GameMode,
  GoodwillRefusalKind,
  IncidentId,
  IncidentOutcome,
  LocationId,
  LossKind,
  MatchStatus,
  PlayerCount,
  PlayerSeatId,
  PlotId,
  ProtagonistDeckId,
  ProtagonistSeatId,
  RoleId,
  ScriptId,
  TableTalkMode,
  TokenKind,
  TragedySetId,
  ViewerSeatId,
};

/** 指示物类型别名（等价于 @tragedy-looper/shared 的 TokenKind） */
export type TokenType = TokenKind;

// ============================================================================
// 目标与卡牌槽位
// ============================================================================

export type ActionCardTarget =
  | { readonly kind: 'character'; readonly characterId: CharacterId }
  | { readonly kind: 'location'; readonly locationId: LocationId };

/** 服务端权威暗置/明置槽位 */
export interface PlacedActionCard {
  readonly slotId: string;
  readonly ownerDeckId: DeckId;
  readonly target: ActionCardTarget;
  readonly cardId: ActionCardId;
  readonly faceUp: boolean;
}

/** 投影到客户端的安全槽位（未翻开且非己方时物理不包含 cardId 与 cardKind） */
export interface ProjectedPlacedActionCard {
  readonly slotId: string;
  readonly ownerDeckId: DeckId;
  readonly target: ActionCardTarget;
  readonly faceUp: boolean;
  readonly cardId?: ActionCardId;
  readonly cardKind?: ActionCardKind;
}

/** 当日结算后的公开翻牌快照（用于前端展示与日志追溯） */
export interface ResolvedCardSnapshot {
  readonly slotId: string;
  readonly ownerDeckId: DeckId;
  readonly target: ActionCardTarget;
  readonly cardId: ActionCardId;
  readonly cardKind: ActionCardKind;
  readonly cancelled: boolean;
  readonly exhausted: boolean;
}

// ============================================================================
// 第 2 层：剧作家机密剧本状态（绝不可向主角或观众下发）
// ============================================================================

export interface ScheduledIncident {
  readonly day: number;
  readonly incidentId: IncidentId;
  readonly culpritId: CharacterId;
}

export interface PublicScheduledIncident {
  readonly day: number;
  readonly incidentId: IncidentId;
}

export interface SecretScenarioState {
  readonly scriptId: string;
  readonly tragedySetId: TragedySetId;
  readonly mainPlotId: PlotId;
  readonly subplotIds: readonly PlotId[];
  readonly castCharacterIds: readonly CharacterId[];
  /** 每个出场角色的原始真实身份（未列出者默认为 'person'） */
  readonly hiddenRolesByCharacter: Readonly<Record<string, RoleId>>;
  /** 角色延迟入场轮回（默认为 1） */
  readonly entersOnLoopByCharacter: Readonly<Record<string, number>>;
  /** 自定义初始地点覆盖（可选） */
  readonly initialLocationOverrides?: Readonly<Record<string, LocationId>>;
  /** 大人物的领地（若有大人物出场） */
  readonly bossTurf?: LocationId;
  /** 事件日程（含凶手，严格保密） */
  readonly scheduledIncidents: readonly ScheduledIncident[];
  /** 兼容 Phase 0 冒烟结构的按日凶手映射 */
  readonly incidentCulpritsByDay: Readonly<Record<number, string>>;
  /** 剧本特殊规则移除的剧作家牌（如剧本 #10 移除 mm_forbid_goodwill） */
  readonly removedMastermindCardIds: readonly ActionCardId[];
  readonly specialRules: readonly string[];
}

/** 公开剧本卡信息（所有视角可见，严禁包含主/支线、隐藏身份或事件凶手） */
export interface PublicScriptSummary {
  readonly scriptId: string;
  readonly tragedySetId: TragedySetId;
  readonly allowFinalGuess: boolean;
  readonly maxLoops: number;
  readonly daysPerLoop: number;
  readonly castCharacterIds: readonly CharacterId[];
  readonly entersOnLoopByCharacter: Readonly<Record<string, number>>;
  readonly bossTurf?: LocationId;
  readonly scheduledIncidents: readonly PublicScheduledIncident[];
  readonly removedMastermindCardIds: readonly ActionCardId[];
  readonly specialRules: readonly string[];
}

// ============================================================================
// 第 3 层：跨轮回状态
// ============================================================================

export interface IncidentRecord {
  readonly day: number;
  readonly incidentId: IncidentId;
  readonly outcome: IncidentOutcome;
}

export interface LoopSummary {
  readonly loop: number;
  readonly endedOnDay: number;
  readonly outcome: 'protagonists_win' | LossKind;
  readonly incidentRecords: readonly IncidentRecord[];
}

export interface LoopState {
  readonly currentLoop: number;
  readonly maxLoops: number;
  readonly daysPerLoop: number;
  readonly status: MatchStatus;
  readonly revealedRoles: Readonly<Record<string, RoleId>>;
  readonly revealedSubplots: readonly PlotId[];
  readonly revealedIncidentCulprits: Readonly<Record<number, CharacterId>>;
  readonly exhaustedCardIds: readonly ActionCardId[];
  readonly usedOncePerLoopAbilities: readonly string[];
  /** 上一轮回结束时身上有 >= 1 好感的角色 ID（包含尸体，供 Threads of Fate 使用） */
  readonly previousLoopGoodwillCharacterIds: readonly CharacterId[];
  readonly henchmanStartLocationByLoop: Readonly<Record<number, LocationId>>;
  readonly loopHistory: readonly LoopSummary[];
  /** Final Guess 逐人指认已通过的身份映射 */
  readonly finalGuessConfirmedRoles: Readonly<Record<string, RoleId>>;
}

// ============================================================================
// 第 4 层：当日状态与显式决策状态机
// ============================================================================

/** 角色公开盘面状态（严格不含任何隐藏身份或临时转化身份） */
export interface CharacterBoardState {
  readonly characterId: CharacterId;
  readonly onBoard: boolean;
  readonly alive: boolean;
  readonly location: LocationId;
  readonly paranoia: number;
  readonly goodwill: number;
  readonly intrigue: number;
  /** 刑警 5 心守护标记（抵消一次死亡后移除） */
  readonly extraGuardMarker: boolean;
  /** 医生 3 心解禁标记（本轮回解除住院患者禁入区限制） */
  readonly forbiddenLocationsRevoked: boolean;
  /** 手下 3 心压制标记（本轮回内该角色作为犯人的事件不会触发） */
  readonly incidentSuppressedThisLoop: boolean;
  /** 当日已发动过的本角色好感能力 ID 列表 */
  readonly usedGoodwillAbilitiesToday: readonly string[];
}

export interface GoodwillAbilityRequest {
  readonly characterId: CharacterId;
  readonly abilityId: string;
  readonly targetCharacterId?: CharacterId;
  readonly targetLocationId?: LocationId;
  readonly paranoiaDelta?: 1 | -1;
  readonly recoverCardId?: ActionCardId;
  readonly incidentDay?: number;
  readonly namedSubplotId?: PlotId;
}

export type DayEndOptionalOption =
  | {
      readonly kind: 'killer_kill_key_person';
      readonly sourceCharacterId: CharacterId;
      readonly targetCharacterId: CharacterId;
    }
  | {
      readonly kind: 'killer_kill_protagonists';
      readonly sourceCharacterId: CharacterId;
    }
  | {
      readonly kind: 'loved_one_kill_protagonists';
      readonly sourceCharacterId: CharacterId;
    }
  | {
      readonly kind: 'time_traveler_low_goodwill_loss';
      readonly sourceCharacterId: CharacterId;
    };

/** 权威显式待决状态（剧作家私有决策在 projectView 中会被替换为中立等待占位） */
export type PendingDecision =
  | {
      readonly kind: 'choose_henchman_location';
      readonly actorSeat: 'mastermind';
      readonly allowedLocations: readonly LocationId[];
    }
  | {
      readonly kind: 'cultist_ignore_forbid_intrigue';
      readonly actorSeat: 'mastermind';
      readonly cultistCharacterId: CharacterId;
      readonly affectedLocation: LocationId;
    }
  | {
      readonly kind: 'resolve_goodwill_refusal';
      readonly actorSeat: 'mastermind';
      readonly request: GoodwillAbilityRequest;
      readonly canAccept: boolean;
      readonly canRefuse: boolean;
    }
  | {
      readonly kind: 'informer_reveal_subplot';
      readonly actorSeat: 'mastermind';
      readonly namedSubplotId: PlotId;
      readonly candidateSubplotIds: readonly PlotId[];
    }
  | {
      readonly kind: 'resolve_incident_choice';
      readonly actorSeat: 'mastermind';
      readonly day: number;
      readonly incidentId: IncidentId;
      readonly culpritId: CharacterId;
      readonly candidateCharacterIds?: readonly CharacterId[];
      readonly secondaryCharacterIds?: readonly CharacterId[];
      readonly candidateLocations?: readonly LocationId[];
    }
  | {
      readonly kind: 'transfer_deck_to_next_leader';
      readonly actorSeat: ProtagonistSeatId;
      readonly nextLeaderSeat: ProtagonistSeatId;
      readonly transferableDeckIds: readonly ProtagonistDeckId[];
    }
  | {
      readonly kind: 'choose_serial_killer_order';
      readonly actorSeat: 'mastermind';
      readonly candidateSerialKillers: readonly {
        readonly characterId: CharacterId;
        readonly victimId: CharacterId;
      }[];
    }
  | {
      readonly kind: 'resolve_day_end_optional';
      readonly actorSeat: 'mastermind';
      readonly options: readonly DayEndOptionalOption[];
    };

/** 面向主角与观众的安全待决提示（绝不泄露任何隐藏身份、凶手或机密候选） */
export type PublicPendingDecision =
  | {
      readonly kind: 'waiting_for_mastermind';
      readonly phase: DayPhase;
    }
  | {
      readonly kind: 'transfer_deck_to_next_leader';
      readonly actorSeat: ProtagonistSeatId;
      readonly nextLeaderSeat: ProtagonistSeatId;
      readonly transferableDeckIds: readonly ProtagonistDeckId[];
    };

export interface DayState {
  readonly currentDay: number;
  readonly phase: DayPhase;
  readonly leaderSeat: ProtagonistSeatId;
  readonly activeProtagonistTurnSeat?: ProtagonistSeatId;
  readonly deckOwnership: Readonly<Record<DeckId, PlayerSeatId>>;
  readonly locationIntrigue: Readonly<Record<LocationId, number>>;
  readonly characters: Readonly<Record<string, CharacterBoardState>>;
  readonly placedCards: readonly PlacedActionCard[];
  readonly lastResolvedCards: readonly ResolvedCardSnapshot[];
  /** 私有：当日已使用的剧作家能力键（projectView 中对非剧作家物理移除） */
  readonly usedMastermindAbilitiesToday: readonly string[];
  /** 私有：当日夜间已触发过的连环杀手 ID（projectView 中对非剧作家物理移除） */
  readonly dayEndResolvedSerialKillers: readonly CharacterId[];
  /** 私有：当日夜间已尝试发动过的可选致命/败北能力键（防止守护标记挡死后同晚重复发动） */
  readonly dayEndUsedOptionalAbilities: readonly string[];
  /** 本轮回截至当日的事件三态记录（公开，不含凶手） */
  readonly incidentRecords: Readonly<Record<number, IncidentRecord>>;
  readonly pendingDecision?: PendingDecision;
}

/** 投影到客户端的安全 DayState */
export interface ProjectedDayState {
  readonly currentDay: number;
  readonly phase: DayPhase;
  readonly leaderSeat: ProtagonistSeatId;
  readonly activeProtagonistTurnSeat?: ProtagonistSeatId;
  readonly deckOwnership: Readonly<Record<DeckId, PlayerSeatId>>;
  readonly locationIntrigue: Readonly<Record<LocationId, number>>;
  readonly characters: Readonly<Record<string, CharacterBoardState>>;
  readonly placedCards: readonly ProjectedPlacedActionCard[];
  readonly lastResolvedCards: readonly ResolvedCardSnapshot[];
  readonly incidentRecords: Readonly<Record<number, IncidentRecord>>;
  readonly pendingDecision?: PendingDecision | PublicPendingDecision;
  readonly usedMastermindAbilitiesToday?: readonly string[];
}

// ============================================================================
// 第 5 层：不可变审计与播报日志
// ============================================================================

export type AuditLogKind =
  | 'system'
  | 'announcement'
  | 'action'
  | 'ability'
  | 'incident'
  | 'loop'
  | 'gm_override'
  | 'manual';

export interface AuditLogEntry {
  readonly seq: number;
  readonly loop: number;
  readonly day: number;
  readonly phase: DayPhase;
  readonly visibility: 'public' | 'mastermind_only';
  readonly kind: AuditLogKind;
  readonly message: string;
  readonly payload?: Readonly<Record<string, unknown>>;
}

// ============================================================================
// 撤销快照（仅存在于服务端权威状态，绝不泄露给主角/观众）
// ============================================================================

export interface UndoSnapshot {
  readonly label: string;
  readonly loopState: LoopState;
  readonly dayState: DayState;
}

// ============================================================================
// 权威对局状态与裁剪后客户端安全视图
// ============================================================================

export interface EngineMatchState {
  readonly matchId: string;
  readonly mode: GameMode;
  readonly playerCount: PlayerCount;
  readonly tableTalk: TableTalkMode;
  readonly gmOverrideEnabled: boolean;
  /** 若为 true，所有非免疫好感能力均由剧作家确认以消除联网时序侧信道（默认 false） */
  readonly strictMastermindConfirm: boolean;
  readonly secretScenario: SecretScenarioState;
  readonly loopState: LoopState;
  readonly dayState: DayState;
  readonly auditLog: readonly AuditLogEntry[];
  readonly undoStack: readonly UndoSnapshot[];
}

export interface ProjectedDeckHandView {
  readonly deckId: DeckId;
  readonly ownerSeat: PlayerSeatId;
  readonly availableCount: number;
  readonly exhaustedCardIds: readonly ActionCardId[];
  /** 仅该牌组控制者可见自己手牌的具体 ID 列表，他人视图物理不存在此字段 */
  readonly availableCardIds?: readonly ActionCardId[];
}

export interface ProjectedMatchView {
  readonly matchId: string;
  readonly viewerSeat: ViewerSeatId;
  readonly mode: GameMode;
  readonly playerCount: PlayerCount;
  readonly tableTalk: TableTalkMode;
  readonly gmOverrideEnabled: boolean;
  readonly publicScript: PublicScriptSummary;
  /** 物理上仅存在于 mastermind 视图中 */
  readonly secretScenario?: SecretScenarioState;
  readonly loopState: LoopState;
  readonly dayState: ProjectedDayState;
  readonly hands: Readonly<Record<DeckId, ProjectedDeckHandView>>;
  readonly auditLog: readonly AuditLogEntry[];
  readonly canUndo: boolean;
  readonly legalActions: readonly EngineAction['type'][];
}

// ============================================================================
// 建局参数（支持官方剧本 ID、完整自定义剧本及 Phase 0 兼容格式）
// ============================================================================

/** Phase 0 兼容的精简剧本入参 */
export interface LegacySecretScenarioInput {
  readonly scriptId: string;
  readonly tragedySetId?: TragedySetId;
  readonly mainPlotId: string;
  readonly subplotIds: readonly string[];
  readonly castCharacterIds?: readonly CharacterId[];
  readonly hiddenRolesByCharacter: Readonly<Record<string, string>>;
  readonly entersOnLoopByCharacter?: Readonly<Record<string, number>>;
  readonly initialLocationOverrides?: Readonly<Record<string, LocationId>>;
  readonly bossTurf?: LocationId;
  readonly scheduledIncidents?: readonly ScheduledIncident[];
  readonly incidentCulpritsByDay: Readonly<Record<number, string>>;
  readonly removedMastermindCardIds?: readonly ActionCardId[];
  readonly specialRules?: readonly string[];
}

export interface CreateMatchOptions {
  readonly matchId: string;
  readonly mode: GameMode;
  readonly playerCount: PlayerCount;
  readonly tableTalk?: TableTalkMode;
  readonly initialLeaderSeat?: ProtagonistSeatId;
  readonly strictMastermindConfirm?: boolean;
  /** 直接选用官方 10 剧本之一（与 secretScenario 二选一） */
  readonly scriptId?: ScriptId;
  /** 自定义机密剧本（或兼容 Phase 0 格式） */
  readonly secretScenario?: SecretScenarioState | LegacySecretScenarioInput;
  /** 可覆盖官方剧本默认轮回数（如剧本支持多档难度） */
  readonly maxLoops?: number;
  /** 可覆盖官方剧本默认每轮天数 */
  readonly daysPerLoop?: number;
  /** 若出场含手下，可预填第 1 轮回手下初始地（缺省则在第 1 天 day_start 由剧作家选定） */
  readonly initialHenchmanLocation?: LocationId;
}

// ============================================================================
// 全量引擎动作（Auto + Manual + GM Override + Undo）
// ============================================================================

export type MastermindAbilityKind =
  | 'brain'
  | 'conspiracy_theorist'
  | 'factor_conspiracy_theorist'
  | 'an_unsettling_rumor'
  | 'doctor_bidirectional';

export type EngineAction =
  // 通用与撤销
  | {
      readonly type: 'toggle_gm_override';
      readonly actorSeat: PlayerSeatId;
      readonly enabled: boolean;
    }
  | {
      readonly type: 'undo';
      readonly actorSeat: PlayerSeatId;
    }
  // 兼容 Phase 0 占位符（无副作用）
  | {
      readonly type: 'advance_phase_placeholder';
      readonly actorSeat: PlayerSeatId;
    }
  // Auto 模式：轮回开局与每日 9 步
  | {
      readonly type: 'choose_henchman_location';
      readonly actorSeat: PlayerSeatId;
      readonly locationId: LocationId;
    }
  | {
      readonly type: 'place_card';
      readonly actorSeat: PlayerSeatId;
      readonly deckId: DeckId;
      readonly cardId: ActionCardId;
      readonly target: ActionCardTarget;
    }
  | {
      readonly type: 'unplace_card';
      readonly actorSeat: PlayerSeatId;
      readonly slotId: string;
    }
  | {
      readonly type: 'resolve_cultist_forbid_intrigue';
      readonly actorSeat: PlayerSeatId;
      readonly ignore: boolean;
    }
  | {
      readonly type: 'use_mastermind_ability';
      readonly actorSeat: PlayerSeatId;
      readonly abilityKind: MastermindAbilityKind;
      readonly sourceCharacterId?: CharacterId;
      readonly target: ActionCardTarget;
      readonly paranoiaDelta?: 1 | -1;
    }
  | {
      readonly type: 'end_mastermind_abilities';
      readonly actorSeat: PlayerSeatId;
    }
  | {
      readonly type: 'request_goodwill_ability';
      readonly actorSeat: PlayerSeatId;
      readonly characterId: CharacterId;
      readonly abilityId: string;
      readonly targetCharacterId?: CharacterId;
      readonly targetLocationId?: LocationId;
      readonly paranoiaDelta?: 1 | -1;
      readonly recoverCardId?: ActionCardId;
      readonly incidentDay?: number;
      readonly namedSubplotId?: PlotId;
    }
  | {
      readonly type: 'respond_goodwill_refusal';
      readonly actorSeat: PlayerSeatId;
      readonly accept: boolean;
    }
  | {
      readonly type: 'informer_select_subplot';
      readonly actorSeat: PlayerSeatId;
      readonly revealedSubplotId: PlotId;
    }
  | {
      readonly type: 'end_goodwill_abilities';
      readonly actorSeat: PlayerSeatId;
    }
  | {
      readonly type: 'resolve_incident_choice';
      readonly actorSeat: PlayerSeatId;
      readonly targetCharacterId?: CharacterId;
      readonly secondaryCharacterId?: CharacterId;
      readonly targetLocationId?: LocationId;
      readonly tokenType?: TokenType;
    }
  | {
      readonly type: 'transfer_deck_to_next_leader';
      readonly actorSeat: PlayerSeatId;
      readonly deckId: ProtagonistDeckId;
    }
  | {
      readonly type: 'choose_serial_killer_order';
      readonly actorSeat: PlayerSeatId;
      readonly characterId: CharacterId;
    }
  | {
      readonly type: 'resolve_day_end_ability';
      readonly actorSeat: PlayerSeatId;
      readonly choice:
        | 'skip'
        | {
            readonly kind:
              | 'killer_kill_key_person'
              | 'killer_kill_protagonists'
              | 'loved_one_kill_protagonists'
              | 'time_traveler_low_goodwill_loss';
            readonly sourceCharacterId: CharacterId;
          };
    }
  // 轮回间隙 Time Spiral 与最终推理 Final Guess
  | {
      readonly type: 'start_next_loop';
      readonly actorSeat: PlayerSeatId;
      readonly henchmanLocation?: LocationId;
    }
  | {
      readonly type: 'enter_final_guess';
      readonly actorSeat: PlayerSeatId;
    }
  | {
      readonly type: 'submit_final_guess_character';
      readonly actorSeat: PlayerSeatId;
      readonly characterId: CharacterId;
      readonly roleId: RoleId;
    }
  | {
      readonly type: 'submit_final_guess';
      readonly actorSeat: PlayerSeatId;
      readonly guesses: Readonly<Record<string, RoleId>>;
    }
  // Manual 轻量人工主持模式动作
  | {
      readonly type: 'manual_reveal_cards';
      readonly actorSeat: PlayerSeatId;
    }
  | {
      readonly type: 'manual_clear_cards';
      readonly actorSeat: PlayerSeatId;
      readonly exhaustOncePerLoop?: boolean;
    }
  | {
      readonly type: 'manual_move_character';
      readonly actorSeat: PlayerSeatId;
      readonly characterId: CharacterId;
      readonly locationId: LocationId;
    }
  | {
      readonly type: 'manual_adjust_token';
      readonly actorSeat: PlayerSeatId;
      readonly target: ActionCardTarget;
      readonly tokenType: TokenType;
      readonly delta: number;
    }
  | {
      readonly type: 'manual_set_character_alive';
      readonly actorSeat: PlayerSeatId;
      readonly characterId: CharacterId;
      readonly alive: boolean;
    }
  | {
      readonly type: 'manual_set_character_marker';
      readonly actorSeat: PlayerSeatId;
      readonly characterId: CharacterId;
      readonly extraGuardMarker?: boolean;
      readonly forbiddenLocationsRevoked?: boolean;
      readonly incidentSuppressedThisLoop?: boolean;
    }
  | {
      readonly type: 'manual_set_phase';
      readonly actorSeat: PlayerSeatId;
      readonly phase: DayPhase;
      readonly day?: number;
      readonly leaderSeat?: ProtagonistSeatId;
      readonly transferDeckId?: ProtagonistDeckId;
    }
  | {
      readonly type: 'manual_set_incident_outcome';
      readonly actorSeat: PlayerSeatId;
      readonly day: number;
      readonly outcome: IncidentOutcome;
    }
  | {
      readonly type: 'manual_reveal_info';
      readonly actorSeat: PlayerSeatId;
      readonly revealRole?: { readonly characterId: CharacterId; readonly roleId: RoleId };
      readonly revealSubplotId?: PlotId;
      readonly revealIncidentCulprit?: { readonly day: number; readonly culpritId: CharacterId };
    }
  | {
      readonly type: 'manual_end_loop';
      readonly actorSeat: PlayerSeatId;
      readonly outcome: 'protagonists_win' | LossKind;
      readonly henchmanLocation?: LocationId;
    }
  | {
      readonly type: 'manual_log';
      readonly actorSeat: PlayerSeatId;
      readonly visibility: 'public' | 'mastermind_only';
      readonly message: string;
    }
  // Auto 模式 GM 手动修正（强制记录审计日志并入撤销栈）
  | {
      readonly type: 'gm_override_move_character';
      readonly actorSeat: PlayerSeatId;
      readonly characterId: CharacterId;
      readonly locationId: LocationId;
      readonly reason?: string;
    }
  | {
      readonly type: 'gm_override_adjust_token';
      readonly actorSeat: PlayerSeatId;
      readonly target: ActionCardTarget;
      readonly tokenType: TokenType;
      readonly delta: number;
      readonly reason?: string;
    }
  | {
      readonly type: 'gm_override_set_character_alive';
      readonly actorSeat: PlayerSeatId;
      readonly characterId: CharacterId;
      readonly alive: boolean;
      readonly reason?: string;
    }
  | {
      readonly type: 'gm_override_set_marker';
      readonly actorSeat: PlayerSeatId;
      readonly characterId: CharacterId;
      readonly extraGuardMarker?: boolean;
      readonly forbiddenLocationsRevoked?: boolean;
      readonly incidentSuppressedThisLoop?: boolean;
      readonly reason?: string;
    }
  | {
      readonly type: 'gm_override_announce';
      readonly actorSeat: PlayerSeatId;
      readonly visibility: 'public' | 'mastermind_only';
      readonly message: string;
    };

export interface ReduceResult {
  readonly nextState: EngineMatchState;
  readonly events: readonly AuditLogEntry[];
}

export interface LegalActionDescriptor {
  readonly type: EngineAction['type'];
  readonly descriptionZh: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}
