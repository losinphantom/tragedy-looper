import {
  buildInitialDeckOwnership,
  isCharacterId,
  isPlotId,
  isRoleId,
  type ActionCardId,
  type CharacterId,
  type LocationId,
  type PlotId,
  type ProtagonistSeatId,
  type RoleId,
  type TragedySetId,
} from '@tragedy-looper/shared';
import {
  handleEndGoodwillAbilities,
  handleEndMastermindAbilities,
  handleInformerSelectSubplot,
  handleRequestGoodwillAbility,
  handleRespondGoodwillRefusal,
  handleUseMastermindAbility,
} from './abilities.js';
import {
  handlePlaceCard,
  handleResolveCultistForbidIntrigue,
  handleUnplaceCard,
} from './cards.js';
import { getLocationNameZh, getOfficialScriptDef, getTragedySetDef } from './catalog.js';
import {
  handleChooseSerialKillerOrder,
  handleEnterFinalGuess,
  handleResolveDayEndAbility,
  handleStartNextLoop,
  handleSubmitFinalGuessBatch,
  handleSubmitFinalGuessCharacter,
  handleTransferDeckToNextLeader,
} from './day-end.js';
import {
  appendLog,
  applyLoopStartEffectsAndBeginDay1,
  prepareLoopBoard,
  withCharacterUpdate,
} from './helpers.js';
import { handleResolveIncidentChoice } from './incidents.js';
import {
  handleGmOverrideAdjustToken,
  handleGmOverrideAnnounce,
  handleGmOverrideMoveCharacter,
  handleGmOverrideSetCharacterAlive,
  handleGmOverrideSetMarker,
  handleManualAdjustToken,
  handleManualClearCards,
  handleManualEndLoop,
  handleManualLog,
  handleManualMoveCharacter,
  handleManualRevealCards,
  handleManualRevealInfo,
  handleManualSetCharacterAlive,
  handleManualSetCharacterMarker,
  handleManualSetIncidentOutcome,
  handleManualSetPhase,
  handleToggleGmOverride,
  handleUndo,
} from './manual.js';
import type {
  CreateMatchOptions,
  EngineAction,
  EngineMatchState,
  LegacySecretScenarioInput,
  ReduceResult,
  ScheduledIncident,
  SecretScenarioState,
} from './types.js';

// ============================================================================
// 剧本规范化与建局入口（createMatch + 向后兼容 createInitialMatchState）
// ============================================================================

function inferTragedySetId(
  mainPlotId: PlotId,
  subplotIds: readonly PlotId[],
): TragedySetId {
  const firstSteps = getTragedySetDef('first_steps');
  const fitsFirstSteps =
    subplotIds.length <= 1 &&
    firstSteps.mainPlotIds.includes(mainPlotId) &&
    subplotIds.every((sp) => firstSteps.subplotIds.includes(sp));
  return fitsFirstSteps ? 'first_steps' : 'basic_tragedy';
}

function normalizeScenarioFromOptions(options: CreateMatchOptions): {
  readonly scenario: SecretScenarioState;
  readonly maxLoops: number;
  readonly daysPerLoop: number;
} {
  if (options.scriptId && !options.secretScenario) {
    const script = getOfficialScriptDef(options.scriptId);
    const hiddenRoles: Record<string, RoleId> = {};
    const entersOnLoop: Record<string, number> = {};
    const initialLocationOverrides: Record<string, LocationId> = {};
    let bossTurf: LocationId | undefined;

    for (const entry of script.cast) {
      hiddenRoles[entry.characterId] = entry.roleId;
      if (entry.entersOnLoop !== undefined) {
        entersOnLoop[entry.characterId] = entry.entersOnLoop;
      }
      if (entry.initialLocationOverride !== undefined) {
        initialLocationOverrides[entry.characterId] = entry.initialLocationOverride;
      }
      if (entry.turf !== undefined) {
        bossTurf = entry.turf;
      }
    }

    const culpritsByDay: Record<number, string> = {};
    const scheduledIncidents: ScheduledIncident[] = script.incidents.map((inc) => {
      culpritsByDay[inc.day] = inc.culpritId;
      return {
        day: inc.day,
        incidentId: inc.incidentId,
        culpritId: inc.culpritId,
      };
    });

    const removedMastermindCardIds: ActionCardId[] = script.specialRules
      .filter((r) => r.code === 'remove_action_card')
      .map((r) => r.cardId);

    const scenario: SecretScenarioState = {
      scriptId: script.id,
      tragedySetId: script.tragedySetId,
      mainPlotId: script.mainPlotId,
      subplotIds: [...script.subplotIds],
      castCharacterIds: script.cast.map((c) => c.characterId),
      hiddenRolesByCharacter: hiddenRoles,
      entersOnLoopByCharacter: entersOnLoop,
      ...(Object.keys(initialLocationOverrides).length > 0 ? { initialLocationOverrides } : {}),
      ...(bossTurf !== undefined ? { bossTurf } : {}),
      scheduledIncidents,
      incidentCulpritsByDay: culpritsByDay,
      removedMastermindCardIds,
      specialRules: script.specialRules.map((r) => r.descriptionZh),
    };

    return {
      scenario,
      maxLoops: options.maxLoops ?? script.defaultLoops,
      daysPerLoop: options.daysPerLoop ?? script.daysPerLoop,
    };
  }

  if (!options.secretScenario) {
    throw new Error('创建对局必须提供官方 scriptId 或自定义 secretScenario');
  }

  const raw = options.secretScenario as LegacySecretScenarioInput;
  const mainPlotId: PlotId = isPlotId(raw.mainPlotId) ? raw.mainPlotId : 'murder_plan';
  const subplotIds: PlotId[] = raw.subplotIds.filter(isPlotId);
  const tragedySetId: TragedySetId =
    raw.tragedySetId ?? inferTragedySetId(mainPlotId, subplotIds);

  const hiddenRoles: Record<string, RoleId> = {};
  for (const [cid, role] of Object.entries(raw.hiddenRolesByCharacter)) {
    hiddenRoles[cid] = isRoleId(role) ? role : 'person';
  }

  // 注意防泄密：若调用方未显式传 castCharacterIds，仅从 hiddenRolesByCharacter 的键推导，
  // 绝不将仅出现在机密 incidentCulpritsByDay 中的角色泄漏进公开 castCharacterIds！
  const castCharacterIds: CharacterId[] = raw.castCharacterIds
    ? [...raw.castCharacterIds]
    : Object.keys(hiddenRoles).filter(isCharacterId);

  const scheduledIncidents: ScheduledIncident[] = raw.scheduledIncidents
    ? [...raw.scheduledIncidents]
    : [];
  const culpritsByDay: Record<number, string> = { ...raw.incidentCulpritsByDay };
  for (const inc of scheduledIncidents) {
    culpritsByDay[inc.day] = inc.culpritId;
  }

  const scenario: SecretScenarioState = {
    scriptId: raw.scriptId,
    tragedySetId,
    mainPlotId,
    subplotIds,
    castCharacterIds,
    hiddenRolesByCharacter: hiddenRoles,
    entersOnLoopByCharacter: raw.entersOnLoopByCharacter ? { ...raw.entersOnLoopByCharacter } : {},
    ...(raw.initialLocationOverrides ? { initialLocationOverrides: raw.initialLocationOverrides } : {}),
    ...(raw.bossTurf !== undefined ? { bossTurf: raw.bossTurf } : {}),
    scheduledIncidents,
    incidentCulpritsByDay: culpritsByDay,
    removedMastermindCardIds: raw.removedMastermindCardIds ? [...raw.removedMastermindCardIds] : [],
    specialRules: raw.specialRules ? [...raw.specialRules] : [],
  };

  const maxLoops = options.maxLoops ?? 3;
  const daysPerLoop = options.daysPerLoop ?? 4;
  if (maxLoops < 1 || daysPerLoop < 1) {
    throw new Error('maxLoops 与 daysPerLoop 必须为正整数');
  }

  return { scenario, maxLoops, daysPerLoop };
}

/** 创建权威对局状态（支持官方 10 剧本、自定义剧本及 Phase 0 兼容入参） */
export function createMatch(options: CreateMatchOptions): EngineMatchState {
  const { scenario, maxLoops, daysPerLoop } = normalizeScenarioFromOptions(options);
  const leaderSeat: ProtagonistSeatId = options.initialLeaderSeat ?? 'protagonist_1';

  const baseState: EngineMatchState = {
    matchId: options.matchId,
    mode: options.mode,
    playerCount: options.playerCount,
    tableTalk: options.tableTalk ?? 'open',
    gmOverrideEnabled: false,
    strictMastermindConfirm: options.strictMastermindConfirm ?? false,
    secretScenario: scenario,
    loopState: {
      currentLoop: 1,
      maxLoops,
      daysPerLoop,
      status: 'playing',
      revealedRoles: {},
      revealedSubplots: [],
      revealedIncidentCulprits: {},
      exhaustedCardIds: [],
      usedOncePerLoopAbilities: [],
      previousLoopGoodwillCharacterIds: [],
      henchmanStartLocationByLoop: {},
      loopHistory: [],
      finalGuessConfirmedRoles: {},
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
      characters: {},
      placedCards: [],
      lastResolvedCards: [],
      usedMastermindAbilitiesToday: [],
      dayEndResolvedSerialKillers: [],
      dayEndUsedOptionalAbilities: [],
      incidentRecords: {},
    },
    auditLog: [
      {
        seq: 1,
        loop: 1,
        day: 1,
        phase: 'day_start',
        visibility: 'public',
        kind: 'system',
        message: `对局已创建（模式：${options.mode}，人数：${options.playerCount} 人）。`,
      },
    ],
    undoStack: [],
  };

  return prepareLoopBoard(baseState, 1, options.initialHenchmanLocation).state;
}

/** 向后兼容 Phase 0 的建局入口别名 */
export function createInitialMatchState(options: CreateMatchOptions): EngineMatchState {
  return createMatch(options);
}

// ============================================================================
// 剧作家选择「手下」轮回初始地点
// ============================================================================

function handleChooseHenchmanLocation(
  initialState: EngineMatchState,
  actorSeat: string,
  locationId: LocationId,
): ReduceResult {
  if (actorSeat !== 'mastermind') {
    throw new Error('仅剧作家可选择「手下」本轮回的初始地点');
  }
  const pending = initialState.dayState.pendingDecision;
  if (!pending || pending.kind !== 'choose_henchman_location') {
    throw new Error('当前无需选择「手下」初始地点');
  }
  if (!pending.allowedLocations.includes(locationId)) {
    throw new Error(`无效的地点：${locationId}`);
  }

  const loop = initialState.loopState.currentLoop;
  const { pendingDecision: _cleared, ...restDay } = initialState.dayState;
  let state: EngineMatchState = {
    ...initialState,
    loopState: {
      ...initialState.loopState,
      henchmanStartLocationByLoop: {
        ...initialState.loopState.henchmanStartLocationByLoop,
        [loop]: locationId,
      },
    },
    dayState: restDay,
  };
  if (state.dayState.characters.henchman) {
    state = withCharacterUpdate(state, 'henchman', (c) => ({
      ...c,
      location: locationId,
    }));
  }

  const locLog = appendLog(
    state,
    'public',
    'system',
    `剧作家将「手下」第 ${loop} 轮回的初始地点设定为：${getLocationNameZh(locationId)}。`,
    { characterId: 'henchman', locationId, loop },
  );
  const started = applyLoopStartEffectsAndBeginDay1(locLog.state);
  return {
    nextState: started.state,
    events: [locLog.entry, ...started.events],
  };
}

// ============================================================================
// 唯一确定性纯函数状态转移入口 reduce(state, action)
// ============================================================================

function requirePlayingState(state: EngineMatchState): void {
  if (state.loopState.status !== 'playing') {
    throw new Error(`当前对局状态为 ${state.loopState.status}，无法执行轮回进行中的操作`);
  }
}

export function reduce(state: EngineMatchState, action: EngineAction): ReduceResult {
  switch (action.type) {
    case 'toggle_gm_override': {
      const res = handleToggleGmOverride(state, action.actorSeat, action.enabled);
      return { nextState: res.state, events: res.events };
    }
    case 'undo': {
      const res = handleUndo(state, action.actorSeat);
      return { nextState: res.state, events: res.events };
    }
    case 'advance_phase_placeholder': {
      return { nextState: state, events: [] };
    }
    case 'choose_henchman_location': {
      requirePlayingState(state);
      return handleChooseHenchmanLocation(state, action.actorSeat, action.locationId);
    }
    case 'place_card': {
      requirePlayingState(state);
      const res = handlePlaceCard(state, {
        actorSeat: action.actorSeat,
        deckId: action.deckId,
        cardId: action.cardId,
        target: action.target,
      });
      return { nextState: res.state, events: res.events };
    }
    case 'unplace_card': {
      requirePlayingState(state);
      const res = handleUnplaceCard(state, action.actorSeat, action.slotId);
      return { nextState: res.state, events: res.events };
    }
    case 'resolve_cultist_forbid_intrigue': {
      requirePlayingState(state);
      const res = handleResolveCultistForbidIntrigue(state, action.actorSeat, action.ignore);
      return { nextState: res.state, events: res.events };
    }
    case 'use_mastermind_ability': {
      requirePlayingState(state);
      const res = handleUseMastermindAbility(state, action.actorSeat, {
        abilityKind: action.abilityKind,
        ...(action.sourceCharacterId !== undefined
          ? { sourceCharacterId: action.sourceCharacterId }
          : {}),
        target: action.target,
        ...(action.paranoiaDelta !== undefined ? { paranoiaDelta: action.paranoiaDelta } : {}),
      });
      return { nextState: res.state, events: res.events };
    }
    case 'end_mastermind_abilities': {
      requirePlayingState(state);
      const res = handleEndMastermindAbilities(state, action.actorSeat);
      return { nextState: res.state, events: res.events };
    }
    case 'request_goodwill_ability': {
      requirePlayingState(state);
      const res = handleRequestGoodwillAbility(state, action.actorSeat, {
        characterId: action.characterId,
        abilityId: action.abilityId,
        ...(action.targetCharacterId !== undefined
          ? { targetCharacterId: action.targetCharacterId }
          : {}),
        ...(action.targetLocationId !== undefined
          ? { targetLocationId: action.targetLocationId }
          : {}),
        ...(action.paranoiaDelta !== undefined ? { paranoiaDelta: action.paranoiaDelta } : {}),
        ...(action.recoverCardId !== undefined ? { recoverCardId: action.recoverCardId } : {}),
        ...(action.incidentDay !== undefined ? { incidentDay: action.incidentDay } : {}),
        ...(action.namedSubplotId !== undefined ? { namedSubplotId: action.namedSubplotId } : {}),
      });
      return { nextState: res.state, events: res.events };
    }
    case 'respond_goodwill_refusal': {
      requirePlayingState(state);
      const res = handleRespondGoodwillRefusal(state, action.actorSeat, action.accept);
      return { nextState: res.state, events: res.events };
    }
    case 'informer_select_subplot': {
      requirePlayingState(state);
      const res = handleInformerSelectSubplot(state, action.actorSeat, action.revealedSubplotId);
      return { nextState: res.state, events: res.events };
    }
    case 'end_goodwill_abilities': {
      requirePlayingState(state);
      const res = handleEndGoodwillAbilities(state, action.actorSeat);
      return { nextState: res.state, events: res.events };
    }
    case 'resolve_incident_choice': {
      requirePlayingState(state);
      const res = handleResolveIncidentChoice(state, action.actorSeat, {
        ...(action.targetCharacterId !== undefined
          ? { targetCharacterId: action.targetCharacterId }
          : {}),
        ...(action.secondaryCharacterId !== undefined
          ? { secondaryCharacterId: action.secondaryCharacterId }
          : {}),
        ...(action.targetLocationId !== undefined
          ? { targetLocationId: action.targetLocationId }
          : {}),
        ...(action.tokenType !== undefined ? { tokenType: action.tokenType } : {}),
      });
      return { nextState: res.state, events: res.events };
    }
    case 'transfer_deck_to_next_leader': {
      requirePlayingState(state);
      const res = handleTransferDeckToNextLeader(state, action.actorSeat, action.deckId);
      return { nextState: res.state, events: res.events };
    }
    case 'choose_serial_killer_order': {
      requirePlayingState(state);
      const res = handleChooseSerialKillerOrder(state, action.actorSeat, action.characterId);
      return { nextState: res.state, events: res.events };
    }
    case 'resolve_day_end_ability': {
      requirePlayingState(state);
      const res = handleResolveDayEndAbility(state, action.actorSeat, action.choice);
      return { nextState: res.state, events: res.events };
    }
    case 'start_next_loop': {
      const res = handleStartNextLoop(state, action.actorSeat, action.henchmanLocation);
      return { nextState: res.state, events: res.events };
    }
    case 'enter_final_guess': {
      const res = handleEnterFinalGuess(state, action.actorSeat);
      return { nextState: res.state, events: res.events };
    }
    case 'submit_final_guess_character': {
      const res = handleSubmitFinalGuessCharacter(
        state,
        action.actorSeat,
        action.characterId,
        action.roleId,
      );
      return { nextState: res.state, events: res.events };
    }
    case 'submit_final_guess': {
      const res = handleSubmitFinalGuessBatch(state, action.actorSeat, action.guesses);
      return { nextState: res.state, events: res.events };
    }
    // Manual 模式
    case 'manual_reveal_cards': {
      const res = handleManualRevealCards(state, action.actorSeat);
      return { nextState: res.state, events: res.events };
    }
    case 'manual_clear_cards': {
      const res = handleManualClearCards(state, action.actorSeat, action.exhaustOncePerLoop);
      return { nextState: res.state, events: res.events };
    }
    case 'manual_move_character': {
      const res = handleManualMoveCharacter(
        state,
        action.actorSeat,
        action.characterId,
        action.locationId,
      );
      return { nextState: res.state, events: res.events };
    }
    case 'manual_adjust_token': {
      const res = handleManualAdjustToken(
        state,
        action.actorSeat,
        action.target,
        action.tokenType,
        action.delta,
      );
      return { nextState: res.state, events: res.events };
    }
    case 'manual_set_character_alive': {
      const res = handleManualSetCharacterAlive(
        state,
        action.actorSeat,
        action.characterId,
        action.alive,
      );
      return { nextState: res.state, events: res.events };
    }
    case 'manual_set_character_marker': {
      const res = handleManualSetCharacterMarker(state, action.actorSeat, {
        characterId: action.characterId,
        ...(action.extraGuardMarker !== undefined
          ? { extraGuardMarker: action.extraGuardMarker }
          : {}),
        ...(action.forbiddenLocationsRevoked !== undefined
          ? { forbiddenLocationsRevoked: action.forbiddenLocationsRevoked }
          : {}),
        ...(action.incidentSuppressedThisLoop !== undefined
          ? { incidentSuppressedThisLoop: action.incidentSuppressedThisLoop }
          : {}),
      });
      return { nextState: res.state, events: res.events };
    }
    case 'manual_set_phase': {
      const res = handleManualSetPhase(state, action.actorSeat, {
        phase: action.phase,
        ...(action.day !== undefined ? { day: action.day } : {}),
        ...(action.leaderSeat !== undefined ? { leaderSeat: action.leaderSeat } : {}),
        ...(action.transferDeckId !== undefined ? { transferDeckId: action.transferDeckId } : {}),
      });
      return { nextState: res.state, events: res.events };
    }
    case 'manual_set_incident_outcome': {
      const res = handleManualSetIncidentOutcome(
        state,
        action.actorSeat,
        action.day,
        action.outcome,
      );
      return { nextState: res.state, events: res.events };
    }
    case 'manual_reveal_info': {
      const res = handleManualRevealInfo(state, action.actorSeat, {
        ...(action.revealRole !== undefined ? { revealRole: action.revealRole } : {}),
        ...(action.revealSubplotId !== undefined
          ? { revealSubplotId: action.revealSubplotId }
          : {}),
        ...(action.revealIncidentCulprit !== undefined
          ? { revealIncidentCulprit: action.revealIncidentCulprit }
          : {}),
      });
      return { nextState: res.state, events: res.events };
    }
    case 'manual_end_loop': {
      const res = handleManualEndLoop(state, action.actorSeat, action.outcome);
      return { nextState: res.state, events: res.events };
    }
    case 'manual_log': {
      const res = handleManualLog(state, action.actorSeat, action.visibility, action.message);
      return { nextState: res.state, events: res.events };
    }
    // GM Override
    case 'gm_override_move_character': {
      const res = handleGmOverrideMoveCharacter(
        state,
        action.actorSeat,
        action.characterId,
        action.locationId,
        action.reason,
      );
      return { nextState: res.state, events: res.events };
    }
    case 'gm_override_adjust_token': {
      const res = handleGmOverrideAdjustToken(
        state,
        action.actorSeat,
        action.target,
        action.tokenType,
        action.delta,
        action.reason,
      );
      return { nextState: res.state, events: res.events };
    }
    case 'gm_override_set_character_alive': {
      const res = handleGmOverrideSetCharacterAlive(
        state,
        action.actorSeat,
        action.characterId,
        action.alive,
        action.reason,
      );
      return { nextState: res.state, events: res.events };
    }
    case 'gm_override_set_marker': {
      const res = handleGmOverrideSetMarker(state, action.actorSeat, {
        characterId: action.characterId,
        ...(action.extraGuardMarker !== undefined
          ? { extraGuardMarker: action.extraGuardMarker }
          : {}),
        ...(action.forbiddenLocationsRevoked !== undefined
          ? { forbiddenLocationsRevoked: action.forbiddenLocationsRevoked }
          : {}),
        ...(action.incidentSuppressedThisLoop !== undefined
          ? { incidentSuppressedThisLoop: action.incidentSuppressedThisLoop }
          : {}),
        ...(action.reason !== undefined ? { reason: action.reason } : {}),
      });
      return { nextState: res.state, events: res.events };
    }
    case 'gm_override_announce': {
      const res = handleGmOverrideAnnounce(
        state,
        action.actorSeat,
        action.visibility,
        action.message,
      );
      return { nextState: res.state, events: res.events };
    }
  }
}
