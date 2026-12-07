import {
  transferDeckOwnershipOnLeaderSwitch,
  type CharacterId,
  type LocationId,
  type ProtagonistDeckId,
  type ProtagonistSeatId,
  type RoleId,
} from '@tragedy-looper/shared';
import {
  getCharacterDef,
  getLocationNameZh,
  getPlotDef,
  getRoleDef,
  getTragedySetDef,
} from './catalog.js';
import {
  appendLog,
  buildResetCharactersForLoop,
  failCurrentLoop,
  getActiveProtagonistSeats,
  getCharacterStartLocationForLoop,
  getDecksOwnedBySeat,
  getEffectiveRole,
  getNextLeaderSeat,
  getOriginalRole,
  hasPlot,
  isCharacterCoveredByMastermindRole,
  killCharacter,
  prepareLoopBoard,
} from './helpers.js';
import type {
  AuditLogEntry,
  CharacterBoardState,
  DayEndOptionalOption,
  EngineMatchState,
} from './types.js';

// ============================================================================
// 步骤 ⑧ 切换领袖（2/3/4 人统一模型：3 人局同步移交 1 副牌组；严格位于步骤 ⑨ 之前）
// ============================================================================

export function enterSwitchLeaderPhase(
  initialState: EngineMatchState,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  let state: EngineMatchState = {
    ...initialState,
    dayState: {
      ...initialState.dayState,
      phase: 'switch_leader',
    },
  };
  const events: AuditLogEntry[] = [];

  const currentLeader = state.dayState.leaderSeat;
  const nextLeader = getNextLeaderSeat(state.playerCount, currentLeader);

  if (state.playerCount === 3) {
    const transferableDeckIds = getDecksOwnedBySeat(state.dayState, currentLeader);
    state = {
      ...state,
      dayState: {
        ...state.dayState,
        pendingDecision: {
          kind: 'transfer_deck_to_next_leader',
          actorSeat: currentLeader,
          nextLeaderSeat: nextLeader,
          transferableDeckIds,
        },
      },
    };
    const logged = appendLog(
      state,
      'public',
      'system',
      `进入切换领袖阶段：3 人局需由当前领袖（${currentLeader}）选择 1 副牌组移交给新领袖（${nextLeader}）。`,
    );
    return { state: logged.state, events: [logged.entry] };
  }

  // 2 人局领袖不变，4 人局顺时针轮转领袖，牌组归属不变
  const nextOwnership = transferDeckOwnershipOnLeaderSwitch(
    state.playerCount,
    state.dayState.deckOwnership,
    currentLeader,
    nextLeader,
  );
  state = {
    ...state,
    dayState: {
      ...state.dayState,
      leaderSeat: nextLeader,
      deckOwnership: nextOwnership,
    },
  };
  if (state.playerCount === 4) {
    const logged = appendLog(
      state,
      'public',
      'system',
      `领袖标记已移交给 ${nextLeader}。`,
      { leaderSeat: nextLeader },
    );
    state = logged.state;
    events.push(logged.entry);
  }

  const dayEndRes = enterDayEndPhase(state);
  return {
    state: dayEndRes.state,
    events: [...events, ...dayEndRes.events],
  };
}

export function handleTransferDeckToNextLeader(
  initialState: EngineMatchState,
  actorSeat: ProtagonistSeatId | 'mastermind',
  deckId: ProtagonistDeckId,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  const pending = initialState.dayState.pendingDecision;
  if (!pending || pending.kind !== 'transfer_deck_to_next_leader') {
    throw new Error('当前不在 3 人局领袖牌组交接决策状态');
  }
  if (actorSeat !== pending.actorSeat) {
    throw new Error(`仅当前领袖（${pending.actorSeat}）可选择移交的牌组`);
  }
  if (!pending.transferableDeckIds.includes(deckId)) {
    throw new Error(`牌组 ${deckId} 不属于当前领袖，无法移交`);
  }

  const nextOwnership = transferDeckOwnershipOnLeaderSwitch(
    initialState.playerCount,
    initialState.dayState.deckOwnership,
    pending.actorSeat,
    pending.nextLeaderSeat,
    deckId,
  );

  const { pendingDecision: _cleared, ...restDay } = initialState.dayState;
  let state: EngineMatchState = {
    ...initialState,
    dayState: {
      ...restDay,
      leaderSeat: pending.nextLeaderSeat,
      deckOwnership: nextOwnership,
    },
  };

  const logged = appendLog(
    state,
    'public',
    'system',
    `领袖已切换为 ${pending.nextLeaderSeat}，并同步接收了牌组 ${deckId}。`,
    { leaderSeat: pending.nextLeaderSeat, transferredDeckId: deckId },
  );
  state = logged.state;

  const dayEndRes = enterDayEndPhase(state);
  return {
    state: dayEndRes.state,
    events: [logged.entry, ...dayEndRes.events],
  };
}

// ============================================================================
// 步骤 ⑨ 夜间结算（R-06 强制先于可选：连环杀手 -> 杀手/挚爱 -> 次日或末日 loop_end）
// ============================================================================

interface SerialKillerTrigger {
  readonly characterId: CharacterId;
  readonly victimId: CharacterId;
}

function findActiveSerialKillerTriggers(state: EngineMatchState): readonly SerialKillerTrigger[] {
  const resolvedSet = new Set(state.dayState.dayEndResolvedSerialKillers);
  const triggers: SerialKillerTrigger[] = [];

  for (const cid of state.secretScenario.castCharacterIds) {
    if (resolvedSet.has(cid)) continue;
    const sk = state.dayState.characters[cid];
    if (!sk || !sk.onBoard || !sk.alive) continue;
    if (getEffectiveRole(state, cid) !== 'serial_killer') continue;

    // R-08 & 语义 9：严格按物理地点统计其他存活角色（忽略尸体，不受大人物领地影响）
    const otherLivingInLoc = state.secretScenario.castCharacterIds.filter((otherId) => {
      if (otherId === cid) return false;
      const other = state.dayState.characters[otherId];
      return Boolean(other && other.onBoard && other.alive && other.location === sk.location);
    });

    if (otherLivingInLoc.length === 1 && otherLivingInLoc[0] !== undefined) {
      triggers.push({ characterId: cid, victimId: otherLivingInLoc[0] });
    }
  }

  return triggers;
}

function findDayEndOptionalOptions(state: EngineMatchState): readonly DayEndOptionalOption[] {
  const usedSet = new Set(state.dayState.dayEndUsedOptionalAbilities);
  const options: DayEndOptionalOption[] = [];

  for (const cid of state.secretScenario.castCharacterIds) {
    const c = state.dayState.characters[cid];
    if (!c || !c.onBoard || !c.alive) continue;
    const originalRole = getOriginalRole(state.secretScenario, cid);

    if (originalRole === 'killer') {
      // 1. 关键人物同地（兼容大人物作为杀手时的领地被动）且 >= 2 阴谋 -> 可选击杀关键人物
      if (!usedSet.has(`killer_kill_key_person:${cid}`)) {
        for (const targetId of state.secretScenario.castCharacterIds) {
          const target = state.dayState.characters[targetId];
          if (!target || !target.onBoard || !target.alive) continue;
          if (
            getOriginalRole(state.secretScenario, targetId) === 'key_person' &&
            target.intrigue >= 2 &&
            isCharacterCoveredByMastermindRole(state, cid, targetId)
          ) {
            options.push({
              kind: 'killer_kill_key_person',
              sourceCharacterId: cid,
              targetCharacterId: targetId,
            });
          }
        }
      }
      // 2. 杀手自身 >= 4 阴谋 -> 可选杀死主角
      if (c.intrigue >= 4 && !usedSet.has(`killer_kill_protagonists:${cid}`)) {
        options.push({
          kind: 'killer_kill_protagonists',
          sourceCharacterId: cid,
        });
      }
    }

    if (originalRole === 'loved_one') {
      // 挚爱自身 >= 3 不安且 >= 1 阴谋 -> 可选杀死主角
      if (
        c.paranoia >= 3 &&
        c.intrigue >= 1 &&
        !usedSet.has(`loved_one_kill_protagonists:${cid}`)
      ) {
        options.push({
          kind: 'loved_one_kill_protagonists',
          sourceCharacterId: cid,
        });
      }
    }

    if (
      originalRole === 'time_traveler' &&
      state.dayState.currentDay === state.loopState.daysPerLoop &&
      c.goodwill <= 2 &&
      !usedSet.has(`time_traveler_low_goodwill_loss:${cid}`)
    ) {
      // 原书（2016 p.38 & 2023 p.14）：时间旅行者末日好感 <= 2 为 [Optional] 判负
      options.push({
        kind: 'time_traveler_low_goodwill_loss',
        sourceCharacterId: cid,
      });
    }
  }

  return options;
}

export function enterDayEndPhase(
  initialState: EngineMatchState,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  const state: EngineMatchState = {
    ...initialState,
    dayState: {
      ...initialState.dayState,
      phase: 'day_end',
    },
  };
  return continueDayEndResolution(state);
}

function continueDayEndResolution(
  initialState: EngineMatchState,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  let state = initialState;
  const events: AuditLogEntry[] = [];

  // R-06：先持续结算全部强制触发的连环杀手（含 Paranoia Virus 实时转化者与伴侣死亡连锁）
  while (state.loopState.status === 'playing') {
    const triggers = findActiveSerialKillerTriggers(state);
    if (triggers.length === 0) {
      break;
    }
    if (triggers.length >= 2) {
      // R-06：多项强制能力冲突由剧作家选择结算顺序
      state = {
        ...state,
        dayState: {
          ...state.dayState,
          pendingDecision: {
            kind: 'choose_serial_killer_order',
            actorSeat: 'mastermind',
            candidateSerialKillers: triggers,
          },
        },
      };
      const priv = appendLog(
        state,
        'mastermind_only',
        'ability',
        '夜间有多名连环杀手同时满足强制击杀条件，请剧作家决定结算顺序。',
      );
      return { state: priv.state, events: [...events, priv.entry] };
    }

    const single = triggers[0]!;
    state = {
      ...state,
      dayState: {
        ...state.dayState,
        dayEndResolvedSerialKillers: [
          ...state.dayState.dayEndResolvedSerialKillers,
          single.characterId,
        ],
      },
    };
    const killRes = killCharacter(state, single.victimId, {
      causeSecret: `${getCharacterDef(single.characterId).nameZh}（连环杀手）夜间独处强制击杀`,
    });
    state = killRes.state;
    events.push(...killRes.events);
    if (killRes.loopFailed) {
      return { state, events };
    }
  }

  if (state.loopState.status !== 'playing') {
    return { state, events };
  }

  // R-06：强制阶段完毕后，检查夜间可选能力（Killer / Loved One）
  const optionalOptions = findDayEndOptionalOptions(state);
  if (optionalOptions.length > 0) {
    state = {
      ...state,
      dayState: {
        ...state.dayState,
        pendingDecision: {
          kind: 'resolve_day_end_optional',
          actorSeat: 'mastermind',
          options: optionalOptions,
        },
      },
    };
    const priv = appendLog(
      state,
      'mastermind_only',
      'ability',
      `夜间存在 ${optionalOptions.length} 项可选剧作家致命能力，等待剧作家决定是否发动。`,
    );
    return { state: priv.state, events: [...events, priv.entry] };
  }

  const finished = finishDayEndAndAdvance(state);
  return {
    state: finished.state,
    events: [...events, ...finished.events],
  };
}

export function handleChooseSerialKillerOrder(
  initialState: EngineMatchState,
  actorSeat: string,
  characterId: CharacterId,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  if (actorSeat !== 'mastermind') {
    throw new Error('仅剧作家可决定夜间强制能力的结算顺序');
  }
  const pending = initialState.dayState.pendingDecision;
  if (!pending || pending.kind !== 'choose_serial_killer_order') {
    throw new Error('当前无需选择连环杀手结算顺序');
  }
  const chosen = pending.candidateSerialKillers.find((t) => t.characterId === characterId);
  if (!chosen) {
    throw new Error(`角色 ${characterId} 不在当前待结算的连环杀手列表中`);
  }

  const { pendingDecision: _cleared, ...restDay } = initialState.dayState;
  let state: EngineMatchState = {
    ...initialState,
    dayState: {
      ...restDay,
      dayEndResolvedSerialKillers: [...restDay.dayEndResolvedSerialKillers, chosen.characterId],
    },
  };

  const killRes = killCharacter(state, chosen.victimId, {
    causeSecret: `${getCharacterDef(chosen.characterId).nameZh}（连环杀手）夜间独处强制击杀`,
  });
  state = killRes.state;
  const events: AuditLogEntry[] = [...killRes.events];

  if (killRes.loopFailed) {
    return { state, events };
  }

  const cont = continueDayEndResolution(state);
  return {
    state: cont.state,
    events: [...events, ...cont.events],
  };
}

export function handleResolveDayEndAbility(
  initialState: EngineMatchState,
  actorSeat: string,
  choice:
    | 'skip'
    | {
        readonly kind:
          | 'killer_kill_key_person'
          | 'killer_kill_protagonists'
          | 'loved_one_kill_protagonists'
          | 'time_traveler_low_goodwill_loss';
        readonly sourceCharacterId: CharacterId;
      },
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  if (actorSeat !== 'mastermind') {
    throw new Error('仅剧作家可决定夜间可选能力的发动');
  }
  const pending = initialState.dayState.pendingDecision;
  if (!pending || pending.kind !== 'resolve_day_end_optional') {
    throw new Error('当前没有待决的夜间可选能力');
  }

  const { pendingDecision: _cleared, ...restDay } = initialState.dayState;
  const state: EngineMatchState = {
    ...initialState,
    dayState: restDay,
  };

  if (choice === 'skip') {
    const finished = finishDayEndAndAdvance(state);
    return { state: finished.state, events: finished.events };
  }

  const matched = pending.options.find(
    (opt) => opt.kind === choice.kind && opt.sourceCharacterId === choice.sourceCharacterId,
  );
  if (!matched) {
    throw new Error('所选夜间能力当前不满足发动条件');
  }

  const usedOptKey = `${matched.kind}:${matched.sourceCharacterId}`;
  const stateMarkedUsed: EngineMatchState = {
    ...state,
    dayState: {
      ...state.dayState,
      dayEndUsedOptionalAbilities: [...state.dayState.dayEndUsedOptionalAbilities, usedOptKey],
    },
  };

  if (matched.kind === 'killer_kill_key_person') {
    const killRes = killCharacter(stateMarkedUsed, matched.targetCharacterId, {
      causeSecret: `${getCharacterDef(matched.sourceCharacterId).nameZh}（杀手）夜间发动能力击杀关键人物`,
    });
    if (killRes.loopFailed) {
      return { state: killRes.state, events: killRes.events };
    }
    const cont = continueDayEndResolution(killRes.state);
    return {
      state: cont.state,
      events: [...killRes.events, ...cont.events],
    };
  }

  const sourceName = getCharacterDef(matched.sourceCharacterId).nameZh;
  if (matched.kind === 'time_traveler_low_goodwill_loss') {
    const failed = failCurrentLoop(
      stateMarkedUsed,
      'rule_loss',
      `${sourceName}（时间旅行者）末日好感 ≤ 2，剧作家发动可选败北条件`,
    );
    return { state: failed.state, events: failed.events };
  }

  const secretReason =
    matched.kind === 'killer_kill_protagonists'
      ? `${sourceName}（杀手）身上阴谋 ≥ 4，夜间发动能力杀死主角`
      : `${sourceName}（挚爱）身上不安 ≥ 3 且阴谋 ≥ 1，夜间发动能力杀死主角`;
  const failed = failCurrentLoop(stateMarkedUsed, 'protagonists_killed', secretReason);
  return { state: failed.state, events: failed.events };
}

// ============================================================================
// 推进至次日或结算末日 loop_end
// ============================================================================

function finishDayEndAndAdvance(
  initialState: EngineMatchState,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  if (initialState.dayState.currentDay < initialState.loopState.daysPerLoop) {
    const nextDay = initialState.dayState.currentDay + 1;
    const resetCharacters: Record<string, CharacterBoardState> = {};
    for (const [cid, c] of Object.entries(initialState.dayState.characters)) {
      // 注意：incidentSuppressedThisLoop（手下 3 心）与 forbiddenLocationsRevoked（医生 3 心）为整轮回生效，次日不重置！
      resetCharacters[cid] = {
        ...c,
        usedGoodwillAbilitiesToday: [],
      };
    }
    const { pendingDecision: _p, activeProtagonistTurnSeat: _t, ...restDay } = initialState.dayState;
    const stateAtDayStart: EngineMatchState = {
      ...initialState,
      dayState: {
        ...restDay,
        currentDay: nextDay,
        phase: 'day_start',
        characters: resetCharacters,
        placedCards: [],
        lastResolvedCards: [],
        usedMastermindAbilitiesToday: [],
        dayEndResolvedSerialKillers: [],
        dayEndUsedOptionalAbilities: [],
      },
    };
    const logged = appendLog(
      stateAtDayStart,
      'public',
      'system',
      `第 ${stateAtDayStart.loopState.currentLoop} 轮回 · 第 ${nextDay} 天开始，进入剧作家盖牌阶段。`,
    );
    return {
      state: {
        ...logged.state,
        dayState: {
          ...logged.state.dayState,
          phase: 'mastermind_play',
        },
      },
      events: [logged.entry],
    };
  }

  return evaluateLoopEnd(initialState);
}

/** 末日轮回结束全量强制败北条件检查（Time Traveler 末日判负已于 day_end 作为 Optional 结算） */
export function evaluateLoopEnd(
  initialState: EngineMatchState,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  const state = initialState;
  const lossReasons: string[] = [];

  // 1. Friend：末日处于死亡状态 -> rule_loss（身份公开统一在 failCurrentLoop 中强制执行）
  for (const cid of state.secretScenario.castCharacterIds) {
    const c = state.dayState.characters[cid];
    if (!c || !c.onBoard) continue;
    if (getOriginalRole(state.secretScenario, cid) === 'friend' && !c.alive) {
      lossReasons.push(`${getRoleDef('friend').nameZh}（${getCharacterDef(cid).nameZh}）在本轮回死亡`);
    }
  }

  // 3. 主线与支线末日败北条件
  if (hasPlot(state.secretScenario, 'light_of_the_avenger')) {
    for (const cid of state.secretScenario.castCharacterIds) {
      if (getOriginalRole(state.secretScenario, cid) === 'brain') {
        const startLoc = getCharacterStartLocationForLoop(state, cid, state.loopState.currentLoop);
        if (state.dayState.locationIntrigue[startLoc] >= 2) {
          lossReasons.push(
            `主线「${getPlotDef('light_of_the_avenger').nameZh}」触发：黑幕初始地（${getLocationNameZh(startLoc)}）阴谋 ≥ 2`,
          );
        }
      }
    }
  }

  if (hasPlot(state.secretScenario, 'a_place_to_protect')) {
    if (state.dayState.locationIntrigue.school >= 2) {
      lossReasons.push(`主线「${getPlotDef('a_place_to_protect').nameZh}」触发：学校阴谋 ≥ 2`);
    }
  }

  if (hasPlot(state.secretScenario, 'the_sealed_item')) {
    if (state.dayState.locationIntrigue.shrine >= 2) {
      lossReasons.push(`主线「${getPlotDef('the_sealed_item').nameZh}」触发：神社阴谋 ≥ 2`);
    }
  }

  if (hasPlot(state.secretScenario, 'sign_with_me')) {
    for (const cid of state.secretScenario.castCharacterIds) {
      const c = state.dayState.characters[cid];
      if (!c || !c.onBoard) continue;
      if (getOriginalRole(state.secretScenario, cid) === 'key_person' && c.intrigue >= 2) {
        lossReasons.push(
          `主线「${getPlotDef('sign_with_me').nameZh}」触发：关键人物（${getCharacterDef(cid).nameZh}）身上阴谋 ≥ 2`,
        );
      }
    }
  }

  if (hasPlot(state.secretScenario, 'change_of_future')) {
    const butterflyOccurred = Object.values(state.dayState.incidentRecords).some(
      (rec) => rec.incidentId === 'butterfly_effect' && rec.outcome !== 'not_triggered',
    );
    if (butterflyOccurred) {
      lossReasons.push(`主线「${getPlotDef('change_of_future').nameZh}」触发：本轮回已发生蝴蝶效应`);
    }
  }

  if (hasPlot(state.secretScenario, 'giant_time_bomb')) {
    for (const cid of state.secretScenario.castCharacterIds) {
      if (getOriginalRole(state.secretScenario, cid) === 'witch') {
        const startLoc = getCharacterStartLocationForLoop(state, cid, state.loopState.currentLoop);
        if (state.dayState.locationIntrigue[startLoc] >= 2) {
          lossReasons.push(
            `主线「${getPlotDef('giant_time_bomb').nameZh}」触发：魔女初始地（${getLocationNameZh(startLoc)}）阴谋 ≥ 2`,
          );
        }
      }
    }
  }

  if (lossReasons.length > 0) {
    return failCurrentLoop(state, 'rule_loss', lossReasons.join('；'));
  }

  // 无任何败北条件命中：主角存活至末日，获得最终胜利！
  const summary = {
    loop: state.loopState.currentLoop,
    endedOnDay: state.dayState.currentDay,
    outcome: 'protagonists_win' as const,
    incidentRecords: Object.values(state.dayState.incidentRecords).sort((a, b) => a.day - b.day),
  };
  const winState: EngineMatchState = {
    ...state,
    loopState: {
      ...state.loopState,
      status: 'protagonists_win',
      loopHistory: [...state.loopState.loopHistory, summary],
    },
  };
  const winLog = appendLog(
    winState,
    'public',
    'loop',
    `第 ${winState.loopState.currentLoop} 轮回顺利度过末日且未触发任何败北条件，主角团打破轮回获得最终胜利！`,
  );
  return {
    state: winLog.state,
    events: [winLog.entry],
  };
}

// ============================================================================
// 轮回间隙（Time Spiral）与最终推理（Final Guess）
// ============================================================================

function assertActiveProtagonistSeat(
  state: EngineMatchState,
  actorSeat: string,
  actionDesc: string,
): void {
  if (actorSeat === 'mastermind') {
    throw new Error(`仅主角方可${actionDesc}`);
  }
  const activeSeats = getActiveProtagonistSeats(state.playerCount);
  if (!activeSeats.includes(actorSeat as ProtagonistSeatId)) {
    throw new Error(
      `座位 ${actorSeat} 在当前 ${state.playerCount} 人局中未激活，无权${actionDesc}`,
    );
  }
}

export function handleStartNextLoop(
  initialState: EngineMatchState,
  actorSeat: string,
  henchmanLocation?: LocationId,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  if (initialState.loopState.status !== 'time_spiral') {
    throw new Error('当前不在轮回间隙（Time Spiral），无法开启下一轮回');
  }
  if (actorSeat === 'mastermind') {
    if (initialState.mode === 'auto') {
      throw new Error('仅主角方可在轮回间隙决定开启下一轮回');
    }
  } else {
    assertActiveProtagonistSeat(initialState, actorSeat, '在轮回间隙开启下一轮回');
  }
  const nextLoop = initialState.loopState.currentLoop + 1;
  if (nextLoop > initialState.loopState.maxLoops) {
    throw new Error('已无剩余轮回次数');
  }
  // 安全权限校验：非剧作家严禁代选「手下」起始地点，必须交由剧作家在开局决策中指定
  const safeHenchmanLocation = actorSeat === 'mastermind' ? henchmanLocation : undefined;
  return prepareLoopBoard(initialState, nextLoop, safeHenchmanLocation);
}

export function handleEnterFinalGuess(
  initialState: EngineMatchState,
  actorSeat: string,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  if (initialState.loopState.status !== 'time_spiral') {
    throw new Error('仅可在轮回间隙（Time Spiral）选择跳过剩余轮回直入最终推理');
  }
  assertActiveProtagonistSeat(initialState, actorSeat, '发起跳过轮回进入最终推理');
  const tragedySet = getTragedySetDef(initialState.secretScenario.tragedySetId);
  if (!tragedySet.allowFinalGuess) {
    throw new Error(`当前剧集「${tragedySet.nameZh}」禁用最终推理（Final Guess）`);
  }

  const resetChars = buildResetCharactersForLoop(
    initialState.secretScenario,
    initialState.loopState.currentLoop,
    initialState.loopState.henchmanStartLocationByLoop,
  );
  const { pendingDecision: _p, activeProtagonistTurnSeat: _t, ...restDay } = initialState.dayState;

  const state: EngineMatchState = {
    ...initialState,
    loopState: {
      ...initialState.loopState,
      status: 'final_guess',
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

  const logged = appendLog(
    state,
    'public',
    'loop',
    '主角团一致决定放弃剩余轮回，盘面已重置为开局状态，直接进入最终推理（Final Guess）！',
  );
  return { state: logged.state, events: [logged.entry] };
}

export function handleSubmitFinalGuessCharacter(
  initialState: EngineMatchState,
  actorSeat: string,
  characterId: CharacterId,
  guessedRoleId: RoleId,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  if (initialState.loopState.status !== 'final_guess') {
    throw new Error('当前不在最终推理（Final Guess）阶段');
  }
  assertActiveProtagonistSeat(initialState, actorSeat, '提交最终推理指认');
  if (!initialState.secretScenario.castCharacterIds.includes(characterId)) {
    throw new Error(`角色 ${characterId} 不在本局出场名单中`);
  }
  if (initialState.loopState.finalGuessConfirmedRoles[characterId] !== undefined) {
    throw new Error(`角色 ${getCharacterDef(characterId).nameZh} 已完成指认`);
  }

  // 始终对照剧本原始真实身份（不受最后一轮 Paranoia Virus 临时转化影响）
  const actualRole = getOriginalRole(initialState.secretScenario, characterId);
  const charName = getCharacterDef(characterId).nameZh;
  const guessedName = getRoleDef(guessedRoleId).nameZh;

  if (guessedRoleId !== actualRole) {
    const state: EngineMatchState = {
      ...initialState,
      loopState: {
        ...initialState.loopState,
        status: 'mastermind_win',
      },
    };
    const logged = appendLog(
      state,
      'public',
      'loop',
      `最终推理失败：对 ${charName} 的指认「${guessedName}」不正确！剧作家获得最终胜利！`,
      { characterId, guessedRoleId, correct: false },
    );
    return { state: logged.state, events: [logged.entry] };
  }

  const nextConfirmed: Record<string, RoleId> = {
    ...initialState.loopState.finalGuessConfirmedRoles,
    [characterId]: actualRole,
  };
  const allConfirmed = initialState.secretScenario.castCharacterIds.every(
    (cid) => nextConfirmed[cid] !== undefined,
  );

  let state: EngineMatchState = {
    ...initialState,
    loopState: {
      ...initialState.loopState,
      status: allConfirmed ? 'protagonists_win' : 'final_guess',
      finalGuessConfirmedRoles: nextConfirmed,
      revealedRoles: {
        ...initialState.loopState.revealedRoles,
        [characterId]: actualRole,
      },
    },
  };

  const events: AuditLogEntry[] = [];
  const stepLog = appendLog(
    state,
    'public',
    'loop',
    `最终推理命中：${charName} 确为「${guessedName}」！`,
    { characterId, guessedRoleId, correct: true },
  );
  state = stepLog.state;
  events.push(stepLog.entry);

  if (allConfirmed) {
    const winLog = appendLog(
      state,
      'public',
      'loop',
      '主角团在最终推理中全部指认正确，逆转打破惨剧轮回获得最终胜利！',
    );
    state = winLog.state;
    events.push(winLog.entry);
  }

  return { state, events };
}

export function handleSubmitFinalGuessBatch(
  initialState: EngineMatchState,
  actorSeat: string,
  guesses: Readonly<Record<string, RoleId>>,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  if (initialState.loopState.status !== 'final_guess') {
    throw new Error('当前不在最终推理（Final Guess）阶段');
  }
  assertActiveProtagonistSeat(initialState, actorSeat, '提交最终推理');

  for (const cid of initialState.secretScenario.castCharacterIds) {
    const guessed: RoleId = guesses[cid] ?? 'person';
    const actual = getOriginalRole(initialState.secretScenario, cid);
    if (guessed !== actual) {
      const charName = getCharacterDef(cid).nameZh;
      const guessedName = getRoleDef(guessed).nameZh;
      const state: EngineMatchState = {
        ...initialState,
        loopState: {
          ...initialState.loopState,
          status: 'mastermind_win',
        },
      };
      const logged = appendLog(
        state,
        'public',
        'loop',
        `最终推理失败：对 ${charName} 的指认「${guessedName}」有误！剧作家获得最终胜利！`,
        { failedCharacterId: cid, guessedRoleId: guessed, correct: false },
      );
      return { state: logged.state, events: [logged.entry] };
    }
  }

  const allConfirmed: Record<string, RoleId> = {};
  for (const cid of initialState.secretScenario.castCharacterIds) {
    allConfirmed[cid] = getOriginalRole(initialState.secretScenario, cid);
  }
  const state: EngineMatchState = {
    ...initialState,
    loopState: {
      ...initialState.loopState,
      status: 'protagonists_win',
      finalGuessConfirmedRoles: allConfirmed,
      revealedRoles: {
        ...initialState.loopState.revealedRoles,
        ...allConfirmed,
      },
    },
  };
  const logged = appendLog(
    state,
    'public',
    'loop',
    '最终推理全部命中！主角团识破所有隐藏身份，获得最终胜利！',
  );
  return { state: logged.state, events: [logged.entry] };
}
