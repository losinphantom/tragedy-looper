import {
  getActiveProtagonistSeats,
  getNextLeaderSeat,
  PROTAGONIST_DECK_IDS,
  resolveMoveDestination,
  type ActionCardId,
  type ActionCardKind,
  type CharacterId,
  type CharacterTrait,
  type DeckId,
  type IncidentId,
  type LocationId,
  type LossKind,
  type MoveDirection,
  type PlayerCount,
  type PlotId,
  type ProtagonistDeckId,
  type ProtagonistSeatId,
  type RoleId,
} from '@tragedy-looper/shared';
import {
  ALL_LOCATIONS,
  getCharacterDef,
  getDeckCardDefs,
  getLocationNameZh,
  getRoleDef,
  getTragedySetDef,
  hasBossTurfPassive,
  isHenchmanChooseEachLoop,
} from './catalog.js';
import type {
  ActionCardTarget,
  AuditLogEntry,
  AuditLogKind,
  CharacterBoardState,
  DayState,
  EngineMatchState,
  LoopState,
  ScheduledIncident,
  SecretScenarioState,
  TokenType,
} from './types.js';

export { getActiveProtagonistSeats, getNextLeaderSeat };

// ============================================================================
// 2×2 移动合成代数适配（直接复用 @tragedy-looper/shared resolveMoveDestination）
// ============================================================================

export type MoveCardKind = 'move_horizontal' | 'move_vertical' | 'move_diagonal';

export function isMoveCardKind(kind: ActionCardKind): kind is MoveCardKind {
  return kind === 'move_horizontal' || kind === 'move_vertical' || kind === 'move_diagonal';
}

function toMoveDirection(kind: MoveCardKind): MoveDirection {
  if (kind === 'move_horizontal') return 'horizontal';
  if (kind === 'move_vertical') return 'vertical';
  return 'diagonal';
}

export function resolveCombinedMovement(
  origin: LocationId,
  moveKinds: readonly MoveCardKind[],
  effectiveForbiddenLocations: readonly LocationId[],
): { readonly destination: LocationId; readonly blockedByForbidden: boolean; readonly moved: boolean } {
  const res = resolveMoveDestination(
    origin,
    moveKinds.map(toMoveDirection),
    effectiveForbiddenLocations,
  );
  return {
    destination: res.destination,
    blockedByForbidden: res.blockedByForbidden,
    moved: res.moved,
  };
}

// ============================================================================
// 日志与状态不可变更新辅助
// ============================================================================

export function appendLog(
  state: EngineMatchState,
  visibility: 'public' | 'mastermind_only',
  kind: AuditLogKind,
  message: string,
  payload?: Readonly<Record<string, unknown>>,
): { readonly state: EngineMatchState; readonly entry: AuditLogEntry } {
  const entry: AuditLogEntry = {
    seq: state.auditLog.length + 1,
    loop: state.loopState.currentLoop,
    day: state.dayState.currentDay,
    phase: state.dayState.phase,
    visibility,
    kind,
    message,
    ...(payload !== undefined ? { payload } : {}),
  };
  return {
    state: {
      ...state,
      auditLog: [...state.auditLog, entry],
    },
    entry,
  };
}

export function pushUndoSnapshot(state: EngineMatchState, label: string): EngineMatchState {
  const snapshot = {
    label,
    loopState: state.loopState,
    dayState: state.dayState,
  };
  return {
    ...state,
    undoStack: [...state.undoStack, snapshot],
  };
}

export function withCharacterUpdate(
  state: EngineMatchState,
  characterId: CharacterId,
  updater: (char: CharacterBoardState) => CharacterBoardState,
): EngineMatchState {
  const existing = state.dayState.characters[characterId];
  if (!existing) {
    throw new Error(`角色 ${characterId} 不在当前对局出场名单中`);
  }
  const updated = updater(existing);
  return {
    ...state,
    dayState: {
      ...state.dayState,
      characters: {
        ...state.dayState.characters,
        [characterId]: updated,
      },
    },
  };
}

export function adjustCharacterToken(
  state: EngineMatchState,
  characterId: CharacterId,
  tokenType: TokenType,
  delta: number,
): { readonly state: EngineMatchState; readonly actualDelta: number; readonly newValue: number } {
  const existing = state.dayState.characters[characterId];
  if (!existing) {
    throw new Error(`角色 ${characterId} 不在当前对局出场名单中`);
  }
  const current = existing[tokenType];
  const next = Math.max(0, current + delta);
  const actualDelta = next - current;
  const nextState = withCharacterUpdate(state, characterId, (char) => ({
    ...char,
    [tokenType]: next,
  }));
  return { state: nextState, actualDelta, newValue: next };
}

export function adjustLocationIntrigue(
  state: EngineMatchState,
  locationId: LocationId,
  delta: number,
): { readonly state: EngineMatchState; readonly actualDelta: number; readonly newValue: number } {
  const current = state.dayState.locationIntrigue[locationId];
  const next = Math.max(0, current + delta);
  const actualDelta = next - current;
  return {
    state: {
      ...state,
      dayState: {
        ...state.dayState,
        locationIntrigue: {
          ...state.dayState.locationIntrigue,
          [locationId]: next,
        },
      },
    },
    actualDelta,
    newValue: next,
  };
}

// ============================================================================
// 规则查询：真实身份、Paranoia Virus 双向实时转换、Factor、尸体语义、大人物领地
// ============================================================================

export function hasPlot(scenario: SecretScenarioState, plotId: PlotId): boolean {
  return scenario.mainPlotId === plotId || scenario.subplotIds.includes(plotId);
}

/** 获取角色的剧本原始真实身份（用于 Final Guess 与轮回重置） */
export function getOriginalRole(scenario: SecretScenarioState, characterId: CharacterId): RoleId {
  return scenario.hiddenRolesByCharacter[characterId] ?? 'person';
}

/**
 * 获取角色在当前盘面的实时有效身份（严格落实 R-07 Paranoia Virus 双向 while 语义）：
 * - 若剧本激活 paranoia_virus，且角色存活、原始身份为 person、当前不安 >= 3，则实时转为 serial_killer
 * - 若同轮回内不安降回 < 3，立即复原为 person
 * - 轮回结束与 Final Guess 始终按 getOriginalRole 核对
 */
export function getEffectiveRole(state: EngineMatchState, characterId: CharacterId): RoleId {
  const original = getOriginalRole(state.secretScenario, characterId);
  const charState = state.dayState.characters[characterId];
  if (!charState || !charState.onBoard || !charState.alive) {
    return original;
  }
  if (
    original === 'person' &&
    hasPlot(state.secretScenario, 'paranoia_virus') &&
    charState.paranoia >= 3
  ) {
    return 'serial_killer';
  }
  return original;
}

/** 角色是否具有当前有效的“关键人物死亡即败北”特性（含都市 >= 2 阴谋时的 Factor，降回 < 2 实时失能） */
export function hasKeyPersonDeathLossAbility(
  state: EngineMatchState,
  characterId: CharacterId,
): boolean {
  const original = getOriginalRole(state.secretScenario, characterId);
  if (original === 'key_person') {
    return true;
  }
  if (original === 'factor' && state.dayState.locationIntrigue.city >= 2) {
    return true;
  }
  return false;
}

/** 角色是否具有当前有效的“误导者剧作家能力”（含学校 >= 2 阴谋时的 Factor，降回 < 2 实时失能） */
export function hasConspiracyTheoristAbility(
  state: EngineMatchState,
  characterId: CharacterId,
): boolean {
  const charState = state.dayState.characters[characterId];
  if (!charState || !charState.onBoard || !charState.alive) {
    return false;
  }
  const original = getOriginalRole(state.secretScenario, characterId);
  if (original === 'conspiracy_theorist') {
    return true;
  }
  if (original === 'factor' && state.dayState.locationIntrigue.school >= 2) {
    return true;
  }
  return false;
}

/** 角色当前有效特征标签（R-08：尸体失去全部特征标签） */
export function getEffectiveTraits(
  state: EngineMatchState,
  characterId: CharacterId,
): readonly CharacterTrait[] {
  const charState = state.dayState.characters[characterId];
  if (!charState || !charState.onBoard || !charState.alive) {
    return [];
  }
  return getCharacterDef(characterId).traits;
}

/** 角色当前有效禁入区（入院患者若被医生 3 心解禁，则本轮回无禁入区） */
export function getEffectiveForbiddenLocations(
  state: EngineMatchState,
  characterId: CharacterId,
): readonly LocationId[] {
  const charState = state.dayState.characters[characterId];
  if (charState?.forbiddenLocationsRevoked) {
    return [];
  }
  return getCharacterDef(characterId).forbiddenLocations;
}

/**
 * 语义 9：大人物（boss）领地（Turf）仅在剧作家发动大人物自身隐藏身份能力时可视作处于领地（或实际位置），
 * 不影响事件同地判定或他人能力/他人连环杀手人数判定。
 */
export function getMastermindRoleEffectiveLocations(
  state: EngineMatchState,
  roleHolderId: CharacterId,
): readonly LocationId[] {
  const charState = state.dayState.characters[roleHolderId];
  if (!charState || !charState.onBoard) {
    return [];
  }
  const locations: LocationId[] = [charState.location];
  if (
    charState.alive &&
    hasBossTurfPassive(roleHolderId) &&
    state.secretScenario.bossTurf &&
    !locations.includes(state.secretScenario.bossTurf)
  ) {
    locations.push(state.secretScenario.bossTurf);
  }
  return locations;
}

export function isLocationCoveredByMastermindRole(
  state: EngineMatchState,
  roleHolderId: CharacterId,
  locationId: LocationId,
): boolean {
  return getMastermindRoleEffectiveLocations(state, roleHolderId).includes(locationId);
}

export function isCharacterCoveredByMastermindRole(
  state: EngineMatchState,
  roleHolderId: CharacterId,
  targetId: CharacterId,
): boolean {
  const target = state.dayState.characters[targetId];
  if (!target || !target.onBoard) {
    return false;
  }
  return getMastermindRoleEffectiveLocations(state, roleHolderId).includes(target.location);
}

/** 严格物理同地判定（用于好感能力、事件与连环杀手人数判定，不受大人物领地影响） */
export function isPhysicallyInSameLocation(
  state: EngineMatchState,
  charA: CharacterId,
  charB: CharacterId,
): boolean {
  const a = state.dayState.characters[charA];
  const b = state.dayState.characters[charB];
  if (!a || !a.onBoard || !b || !b.onBoard) {
    return false;
  }
  return a.location === b.location;
}

export function getLivingCharactersOnBoard(state: EngineMatchState): readonly CharacterBoardState[] {
  return state.secretScenario.castCharacterIds
    .map((id) => state.dayState.characters[id])
    .filter((c): c is CharacterBoardState => Boolean(c && c.onBoard && c.alive));
}

export function getCharacterStartLocationForLoop(
  state: EngineMatchState,
  characterId: CharacterId,
  loopNumber: number,
): LocationId {
  const override = state.secretScenario.initialLocationOverrides?.[characterId];
  if (override) {
    return override;
  }
  if (isHenchmanChooseEachLoop(characterId)) {
    return state.loopState.henchmanStartLocationByLoop[loopNumber] ?? 'city';
  }
  const def = getCharacterDef(characterId);
  return def.initialLocations[0] ?? 'city';
}

// ============================================================================
// 牌组、顺时针座位顺序与可用手牌查询
// ============================================================================

export function getClockwiseProtagonistOrder(
  playerCount: PlayerCount,
  leaderSeat: ProtagonistSeatId,
): readonly ProtagonistSeatId[] {
  const seats = getActiveProtagonistSeats(playerCount);
  const idx = seats.indexOf(leaderSeat);
  if (idx <= 0) {
    return seats;
  }
  return [...seats.slice(idx), ...seats.slice(0, idx)];
}

export function getDecksOwnedBySeat(
  dayState: DayState,
  seat: ProtagonistSeatId,
): readonly ProtagonistDeckId[] {
  return PROTAGONIST_DECK_IDS.filter((deckId) => dayState.deckOwnership[deckId] === seat);
}

/** 查询某副牌组当前尚未耗尽、未被剧本移除、且当日尚未暗置的可用行动牌 */
export function getAvailableCardsForDeck(
  state: EngineMatchState,
  deckId: DeckId,
): readonly ActionCardId[] {
  const allCards = getDeckCardDefs(deckId);
  const removedSet =
    deckId === 'mastermind' ? new Set(state.secretScenario.removedMastermindCardIds) : undefined;
  const exhaustedSet = new Set(state.loopState.exhaustedCardIds);
  const placedCardIds = new Set(state.dayState.placedCards.map((slot) => slot.cardId));

  return allCards
    .filter(
      (card) =>
        !removedSet?.has(card.id) && !exhaustedSet.has(card.id) && !placedCardIds.has(card.id),
    )
    .map((card) => card.id);
}

export function targetKey(target: ActionCardTarget): string {
  return target.kind === 'character' ? `char:${target.characterId}` : `loc:${target.locationId}`;
}

export function formatTargetZh(target: ActionCardTarget): string {
  return target.kind === 'character'
    ? getCharacterDef(target.characterId).nameZh
    : getLocationNameZh(target.locationId);
}

export function formatTokenTypeZh(tokenType: TokenType): string {
  if (tokenType === 'paranoia') return '不安';
  if (tokenType === 'goodwill') return '好感';
  return '阴谋';
}

// ============================================================================
// 统一死亡管线（免疫、守护标记、尸体语义、恋人联动、关键人物即时败北）
// ============================================================================

export interface KillCharacterResult {
  readonly state: EngineMatchState;
  readonly events: readonly AuditLogEntry[];
  readonly actuallyDied: boolean;
  readonly loopFailed: boolean;
}

export function killCharacter(
  initialState: EngineMatchState,
  targetId: CharacterId,
  options?: { readonly deferKeyPersonLoss?: boolean; readonly causeSecret?: string },
): KillCharacterResult {
  const target = initialState.dayState.characters[targetId];
  if (!target || !target.onBoard || !target.alive) {
    return { state: initialState, events: [], actuallyDied: false, loopFailed: false };
  }

  let state = initialState;
  const events: AuditLogEntry[] = [];
  const charName = getCharacterDef(targetId).nameZh;
  const originalRole = getOriginalRole(state.secretScenario, targetId);
  const roleDef = getRoleDef(originalRole);

  // 1. 时间旅行者不死特性（immortal）
  if (roleDef.immortal) {
    const logged = appendLog(
      state,
      'mastermind_only',
      'ability',
      `${charName} 拥有「${roleDef.nameZh}」不死特性，免疫本次死亡。`,
    );
    state = logged.state;
    events.push(logged.entry);
    return { state, events, actuallyDied: false, loopFailed: false };
  }

  // 2. 刑警 5 心守护标记抵消死亡
  if (target.extraGuardMarker) {
    state = withCharacterUpdate(state, targetId, (c) => ({
      ...c,
      extraGuardMarker: false,
    }));
    const logged = appendLog(
      state,
      'public',
      'announcement',
      `${charName} 身上的守护标记发挥了作用，抵消了本次死亡。`,
      { characterId: targetId, guardConsumed: true },
    );
    state = logged.state;
    events.push(logged.entry);
    return { state, events, actuallyDied: false, loopFailed: false };
  }

  // 3. 真正死亡：横置为尸体（R-08 保留 goodwill 供 Threads of Fate 与复活使用；Friend 死亡时不立即公开也不立即结束轮回）
  state = withCharacterUpdate(state, targetId, (c) => ({
    ...c,
    alive: false,
  }));

  const pubDeath = appendLog(state, 'public', 'announcement', `${charName} 死亡了。`, {
    characterId: targetId,
  });
  state = pubDeath.state;
  events.push(pubDeath.entry);

  if (options?.causeSecret) {
    const privDeath = appendLog(
      state,
      'mastermind_only',
      'ability',
      `${charName} 死亡（原因：${options.causeSecret}）。`,
    );
    state = privDeath.state;
    events.push(privDeath.entry);
  }

  // 4. 实时检查 Lover / Loved One 伴侣死亡联动（另一方立即 +6 不安）
  if (originalRole === 'lover' || originalRole === 'loved_one') {
    const partnerRole: RoleId = originalRole === 'lover' ? 'loved_one' : 'lover';
    for (const cid of state.secretScenario.castCharacterIds) {
      if (cid === targetId) continue;
      const partnerState = state.dayState.characters[cid];
      if (!partnerState || !partnerState.onBoard || !partnerState.alive) continue;
      if (getOriginalRole(state.secretScenario, cid) === partnerRole) {
        const adj = adjustCharacterToken(state, cid, 'paranoia', 6);
        state = adj.state;
        const partnerName = getCharacterDef(cid).nameZh;
        const pub = appendLog(
          state,
          'public',
          'announcement',
          `${partnerName} 增加了 6 点不安。`,
          { characterId: cid, tokenType: 'paranoia', delta: 6 },
        );
        state = pub.state;
        events.push(pub.entry);
        const priv = appendLog(
          state,
          'mastermind_only',
          'ability',
          `因伴侣 ${charName} 死亡，${partnerName}（${getRoleDef(partnerRole).nameZh}）立即增加 6 点不安。`,
        );
        state = priv.state;
        events.push(priv.entry);
      }
    }
  }

  // 5. 实时检查 Key Person（或都市 >= 2 阴谋的 Factor）死亡立即触发 rule_loss
  if (!options?.deferKeyPersonLoss && hasKeyPersonDeathLossAbility(state, targetId)) {
    const failed = failCurrentLoop(
      state,
      'rule_loss',
      `${charName}（${originalRole === 'key_person' ? '关键人物' : '都市阴谋≥2的因子'}）死亡，触发即时败北条件。`,
    );
    return {
      state: failed.state,
      events: [...events, ...failed.events],
      actuallyDied: true,
      loopFailed: true,
    };
  }

  return { state, events, actuallyDied: true, loopFailed: false };
}

// ============================================================================
// 统一轮回失败、盘面重置与新轮回开局
// ============================================================================

export function buildResetCharactersForLoop(
  scenario: SecretScenarioState,
  loopNumber: number,
  henchmanStartLocationByLoop: Readonly<Record<number, LocationId>>,
): Readonly<Record<string, CharacterBoardState>> {
  const result: Record<string, CharacterBoardState> = {};
  for (const characterId of scenario.castCharacterIds) {
    const def = getCharacterDef(characterId);
    const entersOn = scenario.entersOnLoopByCharacter[characterId] ?? 1;
    const onBoard = loopNumber >= entersOn;
    const override = scenario.initialLocationOverrides?.[characterId];
    const startLoc: LocationId = override
      ? override
      : isHenchmanChooseEachLoop(characterId)
        ? (henchmanStartLocationByLoop[loopNumber] ?? 'city')
        : (def.initialLocations[0] ?? 'city');
    result[characterId] = {
      characterId,
      onBoard,
      alive: true,
      location: startLoc,
      paranoia: 0,
      goodwill: 0,
      intrigue: 0,
      extraGuardMarker: false,
      forbiddenLocationsRevoked: false,
      incidentSuppressedThisLoop: false,
      usedGoodwillAbilitiesToday: [],
    };
  }
  return result;
}

/** 统一轮回失败处理（R-08 保存含尸体好感快照、语义 8 公开已死 Friend、R-09 First Steps 禁 Final Guess、R-10 严分死因） */
export function failCurrentLoop(
  initialState: EngineMatchState,
  lossKind: LossKind,
  secretReason: string,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  let state = initialState;
  const events: AuditLogEntry[] = [];

  // 公开日志严守 R-10：绝不泄密来源，严分 protagonists_killed 与 rule_loss
  const pubMessage =
    lossKind === 'protagonists_killed'
      ? `第 ${state.loopState.currentLoop} 轮回失败：主角团惨遭杀害！`
      : `第 ${state.loopState.currentLoop} 轮回失败：触发了惨剧败北条件。`;
  const pubLog = appendLog(state, 'public', 'loop', pubMessage, { lossKind });
  state = pubLog.state;
  events.push(pubLog.entry);

  const privLog = appendLog(
    state,
    'mastermind_only',
    'loop',
    `第 ${state.loopState.currentLoop} 轮回败北详情（${lossKind}）：${secretReason}`,
  );
  state = privLog.state;
  events.push(privLog.entry);

  // 语义 8：无论正常末日还是提前进入轮回结束，只要进入 loop_end 时有处于死亡态的 Friend，必须强制公开其身份
  const nextRevealedRoles: Record<string, RoleId> = { ...state.loopState.revealedRoles };
  let revealedAnyDeadFriend = false;
  for (const cid of state.secretScenario.castCharacterIds) {
    const c = state.dayState.characters[cid];
    if (!c || !c.onBoard || c.alive) continue;
    if (getOriginalRole(state.secretScenario, cid) === 'friend') {
      if (nextRevealedRoles[cid] !== 'friend') {
        nextRevealedRoles[cid] = 'friend';
        revealedAnyDeadFriend = true;
        const name = getCharacterDef(cid).nameZh;
        const pubReveal = appendLog(
          state,
          'public',
          'announcement',
          `轮回清算：死亡角色 ${name} 的真实身份被揭露为「${getRoleDef('friend').nameZh}」！`,
          { characterId: cid, roleId: 'friend' },
        );
        state = pubReveal.state;
        events.push(pubReveal.entry);
      }
    }
  }
  if (revealedAnyDeadFriend) {
    state = {
      ...state,
      loopState: {
        ...state.loopState,
        revealedRoles: nextRevealedRoles,
      },
    };
  }

  // R-08：记录本轮回结束时身上有 >= 1 好感的角色 ID（包含尸体！）供 Threads of Fate 下轮开局使用
  const goodwillHolders: CharacterId[] = state.secretScenario.castCharacterIds.filter((cid) => {
    const c = state.dayState.characters[cid];
    return Boolean(c && c.onBoard && c.goodwill >= 1);
  });

  const summary = {
    loop: state.loopState.currentLoop,
    endedOnDay: state.dayState.currentDay,
    outcome: lossKind,
    incidentRecords: Object.values(state.dayState.incidentRecords).sort((a, b) => a.day - b.day),
  };

  const tragedySet = getTragedySetDef(state.secretScenario.tragedySetId);
  const hasMoreLoops = state.loopState.currentLoop < state.loopState.maxLoops;

  const { pendingDecision: _droppedPending, activeProtagonistTurnSeat: _droppedTurn, ...restDay } =
    state.dayState;

  if (hasMoreLoops) {
    const nextLoopState: LoopState = {
      ...state.loopState,
      status: 'time_spiral',
      previousLoopGoodwillCharacterIds: goodwillHolders,
      loopHistory: [...state.loopState.loopHistory, summary],
    };
    state = {
      ...state,
      loopState: nextLoopState,
      dayState: {
        ...restDay,
        placedCards: [],
      },
    };
    const tsLog = appendLog(
      state,
      'public',
      'loop',
      `进入轮回间隙（Time Spiral）。剩余轮回：${state.loopState.maxLoops - state.loopState.currentLoop} 次。`,
    );
    state = tsLog.state;
    events.push(tsLog.entry);
    return { state, events };
  }

  // 所有轮回已耗尽
  if (tragedySet.allowFinalGuess) {
    // 进入 Final Guess：重置盘面为开局态（确保按原始身份核对，清除 Paranoia Virus 等轮回内临时状态）
    const resetChars = buildResetCharactersForLoop(
      state.secretScenario,
      state.loopState.currentLoop,
      state.loopState.henchmanStartLocationByLoop,
    );
    state = {
      ...state,
      loopState: {
        ...state.loopState,
        status: 'final_guess',
        previousLoopGoodwillCharacterIds: goodwillHolders,
        loopHistory: [...state.loopState.loopHistory, summary],
        finalGuessConfirmedRoles: {},
      },
      dayState: {
        ...restDay,
        locationIntrigue: { hospital: 0, shrine: 0, city: 0, school: 0 },
        characters: resetChars,
        placedCards: [],
        lastResolvedCards: [],
        usedMastermindAbilitiesToday: [],
        dayEndResolvedSerialKillers: [],
        dayEndUsedOptionalAbilities: [],
      },
    };
    const fgLog = appendLog(
      state,
      'public',
      'loop',
      '所有轮回均已结束，盘面已重置为开局状态，进入最终推理（Final Guess）！',
    );
    state = fgLog.state;
    events.push(fgLog.entry);
    return { state, events };
  }

  // First Steps 禁用 Final Guess（R-09）：直接判剧作家获胜
  state = {
    ...state,
    loopState: {
      ...state.loopState,
      status: 'mastermind_win',
      previousLoopGoodwillCharacterIds: goodwillHolders,
      loopHistory: [...state.loopState.loopHistory, summary],
    },
    dayState: {
      ...restDay,
      placedCards: [],
    },
  };
  const winLog = appendLog(
    state,
    'public',
    'loop',
    '所有轮回均已失败（当前剧集不启用最终推理），剧作家获得最终胜利！',
  );
  state = winLog.state;
  events.push(winLog.entry);
  return { state, events };
}

/** 执行轮回开局效果（Threads of Fate + 已暴露 Friend + 进入第 1 天） */
export function applyLoopStartEffectsAndBeginDay1(
  initialState: EngineMatchState,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  let state = initialState;
  const events: AuditLogEntry[] = [];

  // 1. Threads of Fate：第 2 轮回起，对上轮回结束时有好感的角色（含尸体）放 2 不安
  if (
    state.loopState.currentLoop >= 2 &&
    hasPlot(state.secretScenario, 'threads_of_fate') &&
    state.loopState.previousLoopGoodwillCharacterIds.length > 0
  ) {
    for (const cid of state.loopState.previousLoopGoodwillCharacterIds) {
      const c = state.dayState.characters[cid];
      if (!c || !c.onBoard) continue;
      const adj = adjustCharacterToken(state, cid, 'paranoia', 2);
      state = adj.state;
      const name = getCharacterDef(cid).nameZh;
      const pub = appendLog(state, 'public', 'announcement', `轮回开局：${name} 增加了 2 点不安。`, {
        characterId: cid,
        tokenType: 'paranoia',
        delta: 2,
      });
      state = pub.state;
      events.push(pub.entry);
      const priv = appendLog(
        state,
        'mastermind_only',
        'ability',
        `支线「因果之线」触发：${name} 上轮回结束时带有好感，开局增加 2 点不安。`,
      );
      state = priv.state;
      events.push(priv.entry);
    }
  }

  // 2. Friend：若身份已在先前轮回公开，开局获得 1 好感
  for (const cid of state.secretScenario.castCharacterIds) {
    const c = state.dayState.characters[cid];
    if (!c || !c.onBoard) continue;
    if (
      getOriginalRole(state.secretScenario, cid) === 'friend' &&
      state.loopState.revealedRoles[cid] === 'friend'
    ) {
      const adj = adjustCharacterToken(state, cid, 'goodwill', 1);
      state = adj.state;
      const name = getCharacterDef(cid).nameZh;
      const pub = appendLog(
        state,
        'public',
        'announcement',
        `轮回开局：已揭露为「${getRoleDef('friend').nameZh}」的 ${name} 获得了 1 点好感。`,
        { characterId: cid, tokenType: 'goodwill', delta: 1 },
      );
      state = pub.state;
      events.push(pub.entry);
    }
  }

  // 3. 记录第 1 天晨间并推进到 mastermind_play（auto 模式）或停在 day_start（manual 模式）
  if (state.mode === 'auto') {
    const dayLog = appendLog(
      state,
      'public',
      'system',
      `第 ${state.loopState.currentLoop} 轮回 · 第 ${state.dayState.currentDay} 天开始，进入剧作家盖牌阶段。`,
    );
    state = {
      ...dayLog.state,
      dayState: {
        ...dayLog.state.dayState,
        phase: 'mastermind_play',
      },
    };
    events.push(dayLog.entry);
  } else {
    const dayLog = appendLog(
      state,
      'public',
      'system',
      `第 ${state.loopState.currentLoop} 轮回 · 第 ${state.dayState.currentDay} 天开始（人工主持模式）。`,
    );
    state = dayLog.state;
    events.push(dayLog.entry);
  }

  return { state, events };
}

/** 构造进入下一轮回或第 1 轮回的初始盘面（若含手下且未指定初始地，则挂起选点决策） */
export function prepareLoopBoard(
  initialState: EngineMatchState,
  targetLoop: number,
  henchmanLocation?: LocationId,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  const hasHenchman = initialState.secretScenario.castCharacterIds.includes('henchman');
  const nextHenchmanMap: Record<number, LocationId> = {
    ...initialState.loopState.henchmanStartLocationByLoop,
  };
  if (hasHenchman && henchmanLocation) {
    nextHenchmanMap[targetLoop] = henchmanLocation;
  }

  const resetCharacters = buildResetCharactersForLoop(
    initialState.secretScenario,
    targetLoop,
    nextHenchmanMap,
  );

  const { pendingDecision: _p, activeProtagonistTurnSeat: _t, ...restDay } = initialState.dayState;

  let state: EngineMatchState = {
    ...initialState,
    loopState: {
      ...initialState.loopState,
      currentLoop: targetLoop,
      status: 'playing',
      exhaustedCardIds: [],
      usedOncePerLoopAbilities: [],
      henchmanStartLocationByLoop: nextHenchmanMap,
      finalGuessConfirmedRoles: {},
    },
    dayState: {
      ...restDay,
      currentDay: 1,
      phase: 'day_start',
      locationIntrigue: { hospital: 0, shrine: 0, city: 0, school: 0 },
      characters: resetCharacters,
      placedCards: [],
      lastResolvedCards: [],
      usedMastermindAbilitiesToday: [],
      dayEndResolvedSerialKillers: [],
      dayEndUsedOptionalAbilities: [],
      incidentRecords: {},
    },
  };

  if (hasHenchman && !henchmanLocation && state.mode === 'auto') {
    state = {
      ...state,
      dayState: {
        ...state.dayState,
        pendingDecision: {
          kind: 'choose_henchman_location',
          actorSeat: 'mastermind',
          allowedLocations: ALL_LOCATIONS,
        },
      },
    };
    const logged = appendLog(
      state,
      'public',
      'system',
      `第 ${targetLoop} 轮回开始，等待剧作家选择「手下」本轮回的初始地点。`,
    );
    return { state: logged.state, events: [logged.entry] };
  }

  return applyLoopStartEffectsAndBeginDay1(state);
}

export function getScheduledIncidentForDay(
  scenario: SecretScenarioState,
  day: number,
): ScheduledIncident | undefined {
  return scenario.scheduledIncidents.find((inc) => inc.day === day);
}

export function getIncidentNameFallback(incidentId: IncidentId): string {
  return incidentId;
}
