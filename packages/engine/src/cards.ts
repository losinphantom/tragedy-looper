import {
  PROTAGONIST_DECK_IDS,
  type ActionCardId,
  type CharacterId,
  type DeckId,
  type LocationId,
  type PlayerSeatId,
  type ProtagonistDeckId,
  type ProtagonistSeatId,
} from '@tragedy-looper/shared';
import { getActionCardDef, getCharacterDef, getLocationNameZh } from './catalog.js';
import {
  adjustCharacterToken,
  adjustLocationIntrigue,
  appendLog,
  formatTargetZh,
  getAvailableCardsForDeck,
  getClockwiseProtagonistOrder,
  getDecksOwnedBySeat,
  getEffectiveForbiddenLocations,
  getOriginalRole,
  isCharacterCoveredByMastermindRole,
  isLocationCoveredByMastermindRole,
  isMoveCardKind,
  pushUndoSnapshot,
  resolveCombinedMovement,
  targetKey,
  withCharacterUpdate,
  type MoveCardKind,
} from './helpers.js';
import type {
  ActionCardTarget,
  AuditLogEntry,
  EngineMatchState,
  PlacedActionCard,
  ResolvedCardSnapshot,
} from './types.js';

// ============================================================================
// 步骤 ② 剧作家盖牌 & 步骤 ③ 主角顺时针盖牌（兼容 Auto 与 Manual 双模）
// ============================================================================

function validatePlacementTarget(state: EngineMatchState, target: ActionCardTarget): void {
  if (target.kind === 'location') {
    return;
  }
  const c = state.dayState.characters[target.characterId];
  if (!c || !c.onBoard) {
    throw new Error(`角色 ${getCharacterDef(target.characterId).nameZh} 尚未入场，不能作为行动牌目标`);
  }
  if (!c.alive) {
    throw new Error(`角色 ${getCharacterDef(target.characterId).nameZh} 已死亡，尸体不能放置行动牌`);
  }
}

/** 分配全局唯一且绝不泄露 cardId 的暗置槽位 ID（撤回或撤销后均绝不撞号） */
function allocateSlotId(state: EngineMatchState, deckId: DeckId): string {
  const existing = new Set(state.dayState.placedCards.map((s) => s.slotId));
  let seq = state.auditLog.length + 1;
  let candidate = `slot_${state.dayState.currentDay}_${deckId}_${seq}`;
  while (existing.has(candidate)) {
    seq += 1;
    candidate = `slot_${state.dayState.currentDay}_${deckId}_${seq}`;
  }
  return candidate;
}

function findNextProtagonistTurnSeat(state: EngineMatchState): ProtagonistSeatId | undefined {
  const order = getClockwiseProtagonistOrder(state.playerCount, state.dayState.leaderSeat);
  const placedDecks = new Set(state.dayState.placedCards.map((s) => s.ownerDeckId));

  for (const seat of order) {
    const ownedDecks = getDecksOwnedBySeat(state.dayState, seat);
    const hasPendingDeck = ownedDecks.some(
      (deckId) => !placedDecks.has(deckId) && getAvailableCardsForDeck(state, deckId).length > 0,
    );
    if (hasPendingDeck) {
      return seat;
    }
  }
  return undefined;
}

export function handlePlaceCard(
  initialState: EngineMatchState,
  params: {
    readonly actorSeat: PlayerSeatId;
    readonly deckId: DeckId;
    readonly cardId: ActionCardId;
    readonly target: ActionCardTarget;
  },
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  const { actorSeat, deckId, cardId, target } = params;

  if (initialState.loopState.status !== 'playing') {
    throw new Error('当前对局不在进行中状态，无法放置行动牌');
  }
  if (initialState.dayState.pendingDecision) {
    throw new Error('请先完成当前待决决策再放置行动牌');
  }

  if (initialState.dayState.deckOwnership[deckId] !== actorSeat) {
    throw new Error(`座位 ${actorSeat} 无权操作牌组 ${deckId}`);
  }
  const cardDef = getActionCardDef(cardId);
  if (cardDef.deckId !== deckId) {
    throw new Error(`行动牌 ${cardId} 不属于牌组 ${deckId}`);
  }
  const available = getAvailableCardsForDeck(initialState, deckId);
  if (!available.includes(cardId)) {
    throw new Error(`行动牌「${cardDef.nameZh}」当前不可用（已耗尽、已移除或当日已暗置）`);
  }
  validatePlacementTarget(initialState, target);

  // Manual 轻量人工主持模式：自由盖牌，不自动跳阶段
  if (initialState.mode === 'manual') {
    let state = pushUndoSnapshot(initialState, `暗置行动牌（${deckId}）`);
    const slotId = allocateSlotId(state, deckId);
    const newSlot: PlacedActionCard = {
      slotId,
      ownerDeckId: deckId,
      target,
      cardId,
      faceUp: false,
    };
    state = {
      ...state,
      dayState: {
        ...state.dayState,
        placedCards: [...state.dayState.placedCards, newSlot],
      },
    };
    const logged = appendLog(
      state,
      'public',
      'action',
      `牌组 ${deckId} 在 ${formatTargetZh(target)} 上暗置了 1 张行动牌。`,
      { slotId, ownerDeckId: deckId, target },
    );
    return { state: logged.state, events: [logged.entry] };
  }

  // Auto 全自动模式严格按步骤 ② 与步骤 ③ 校验
  const phase = initialState.dayState.phase;
  const tKey = targetKey(target);

  if (phase === 'mastermind_play') {
    if (actorSeat !== 'mastermind' || deckId !== 'mastermind') {
      throw new Error('当前为剧作家盖牌阶段，仅剧作家可暗置剧作家行动牌');
    }
    const mmPlaced = initialState.dayState.placedCards.filter((s) => s.ownerDeckId === 'mastermind');
    if (mmPlaced.some((s) => targetKey(s.target) === tKey)) {
      throw new Error(`剧作家不能在同一目标（${formatTargetZh(target)}）上叠放两张行动牌`);
    }

    const totalPossibleMM = mmPlaced.length + available.length;
    const requiredCount = Math.min(3, totalPossibleMM);
    if (mmPlaced.length >= requiredCount) {
      throw new Error('剧作家本回合已放满所需张数');
    }

    const slotId = allocateSlotId(initialState, 'mastermind');
    const newSlot: PlacedActionCard = {
      slotId,
      ownerDeckId: 'mastermind',
      target,
      cardId,
      faceUp: false,
    };
    let state: EngineMatchState = {
      ...initialState,
      dayState: {
        ...initialState.dayState,
        placedCards: [...initialState.dayState.placedCards, newSlot],
      },
    };
    const events: AuditLogEntry[] = [];
    const pub = appendLog(
      state,
      'public',
      'action',
      `剧作家在 ${formatTargetZh(target)} 上暗置了 1 张行动牌。`,
      { slotId, ownerDeckId: 'mastermind', target },
    );
    state = pub.state;
    events.push(pub.entry);

    if (mmPlaced.length + 1 >= requiredCount) {
      const nextSeat = findNextProtagonistTurnSeat(state);
      if (!nextSeat) {
        const resolved = enterCardResolvePhase(state);
        return { state: resolved.state, events: [...events, ...resolved.events] };
      }
      state = {
        ...state,
        dayState: {
          ...state.dayState,
          phase: 'protagonists_play',
          activeProtagonistTurnSeat: nextSeat,
        },
      };
      const phaseLog = appendLog(
        state,
        'public',
        'system',
        `剧作家盖牌完毕，进入主角盖牌阶段（当前轮到 ${nextSeat}）。`,
      );
      state = phaseLog.state;
      events.push(phaseLog.entry);
    }

    return { state, events };
  }

  if (phase === 'protagonists_play') {
    if (deckId === 'mastermind') {
      throw new Error('当前为主角盖牌阶段，不能放置剧作家行动牌');
    }
    const activeSeat =
      initialState.dayState.activeProtagonistTurnSeat ?? findNextProtagonistTurnSeat(initialState);
    if (actorSeat !== activeSeat) {
      throw new Error(`当前按顺时针顺序轮到 ${activeSeat ?? '无'} 盖牌，而非 ${actorSeat}`);
    }
    const alreadyPlacedFromDeck = initialState.dayState.placedCards.some(
      (s) => s.ownerDeckId === deckId,
    );
    if (alreadyPlacedFromDeck) {
      throw new Error(`牌组 ${deckId} 今日已经暗置过 1 张行动牌`);
    }
    const heroOverlap = initialState.dayState.placedCards.some(
      (s) =>
        PROTAGONIST_DECK_IDS.includes(s.ownerDeckId as ProtagonistDeckId) &&
        targetKey(s.target) === tKey,
    );
    if (heroOverlap) {
      throw new Error(`不能与其他主角牌组叠放在同一目标（${formatTargetZh(target)}）上`);
    }

    const slotId = allocateSlotId(initialState, deckId);
    const newSlot: PlacedActionCard = {
      slotId,
      ownerDeckId: deckId,
      target,
      cardId,
      faceUp: false,
    };
    let state: EngineMatchState = {
      ...initialState,
      dayState: {
        ...initialState.dayState,
        placedCards: [...initialState.dayState.placedCards, newSlot],
      },
    };
    const events: AuditLogEntry[] = [];
    const pub = appendLog(
      state,
      'public',
      'action',
      `主角牌组 ${deckId} 在 ${formatTargetZh(target)} 上暗置了 1 张行动牌。`,
      { slotId, ownerDeckId: deckId, target },
    );
    state = pub.state;
    events.push(pub.entry);

    const nextSeat = findNextProtagonistTurnSeat(state);
    if (!nextSeat) {
      const resolved = enterCardResolvePhase(state);
      return { state: resolved.state, events: [...events, ...resolved.events] };
    }

    state = {
      ...state,
      dayState: {
        ...state.dayState,
        activeProtagonistTurnSeat: nextSeat,
      },
    };
    return { state, events };
  }

  throw new Error(`当前阶段（${phase}）不允许放置行动牌`);
}

export function handleUnplaceCard(
  initialState: EngineMatchState,
  actorSeat: PlayerSeatId,
  slotId: string,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  const slot = initialState.dayState.placedCards.find((s) => s.slotId === slotId);
  if (!slot) {
    throw new Error(`未找到暗置槽位 ${slotId}`);
  }
  if (initialState.mode === 'auto') {
    if (
      initialState.dayState.phase !== 'mastermind_play' &&
      initialState.dayState.phase !== 'protagonists_play'
    ) {
      throw new Error('当前阶段已翻牌，不可撤回暗置牌');
    }
    if (slot.faceUp) {
      throw new Error('已翻开的牌不可撤回');
    }
    if (initialState.dayState.deckOwnership[slot.ownerDeckId] !== actorSeat) {
      throw new Error('只能撤回自己当前阶段暗置的行动牌');
    }
    if (
      initialState.dayState.phase === 'protagonists_play' &&
      slot.ownerDeckId === 'mastermind'
    ) {
      throw new Error('剧作家盖牌阶段已锁定，不可撤回剧作家牌');
    }
    if (
      initialState.dayState.phase === 'protagonists_play' &&
      actorSeat !== initialState.dayState.activeProtagonistTurnSeat
    ) {
      throw new Error('上一位主角已盖牌完毕并交出顺位，不可再撤回');
    }
  } else {
    if (
      actorSeat !== 'mastermind' &&
      initialState.dayState.deckOwnership[slot.ownerDeckId] !== actorSeat
    ) {
      throw new Error('无权撤回他人放置的行动牌');
    }
  }

  let state =
    initialState.mode === 'manual' ? pushUndoSnapshot(initialState, '撤回暗置牌') : initialState;
  state = {
    ...state,
    dayState: {
      ...state.dayState,
      placedCards: state.dayState.placedCards.filter((s) => s.slotId !== slotId),
    },
  };
  const logged = appendLog(
    state,
    'public',
    'action',
    `牌组 ${slot.ownerDeckId} 撤回了位于 ${formatTargetZh(slot.target)} 的暗置牌。`,
    { slotId, ownerDeckId: slot.ownerDeckId },
  );
  return { state: logged.state, events: [logged.entry] };
}

// ============================================================================
// 步骤 ④ 翻牌与 4 阶优先级结算管线（R-02, R-03, R-04, R-05 + 语义 7 Cultist + Time Traveler）
// ============================================================================

export function enterCardResolvePhase(
  initialState: EngineMatchState,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  const { activeProtagonistTurnSeat: _clearedTurn, ...restDay } = initialState.dayState;
  const revealedSlots = restDay.placedCards.map((slot) => ({
    ...slot,
    faceUp: true,
  }));

  let state: EngineMatchState = {
    ...initialState,
    dayState: {
      ...restDay,
      phase: 'card_resolve',
      placedCards: revealedSlots,
    },
  };
  const events: AuditLogEntry[] = [];

  const revealSummary = revealedSlots
    .map((s) => `${s.ownerDeckId}:${getActionCardDef(s.cardId).nameZh}@${formatTargetZh(s.target)}`)
    .join('，');
  const pubReveal = appendLog(
    state,
    'public',
    'action',
    `全部暗置行动牌统一翻开：${revealSummary || '无'}。`,
  );
  state = pubReveal.state;
  events.push(pubReveal.entry);

  // ---- 阶 1：Forbid Movement（仅作用于角色目标） ----
  const forbidMoveCharIds = new Set<CharacterId>();
  for (const slot of revealedSlots) {
    const def = getActionCardDef(slot.cardId);
    if (def.kind === 'forbid_movement' && slot.target.kind === 'character') {
      forbidMoveCharIds.add(slot.target.characterId);
    }
  }

  // ---- 阶 2：全部移动牌（R-05 幂等去重 + XOR 合成 + 禁入区校验） ----
  const movesByChar = new Map<CharacterId, MoveCardKind[]>();
  for (const slot of revealedSlots) {
    const def = getActionCardDef(slot.cardId);
    if (slot.target.kind === 'character' && isMoveCardKind(def.kind)) {
      const cid = slot.target.characterId;
      if (forbidMoveCharIds.has(cid)) {
        continue;
      }
      const list = movesByChar.get(cid) ?? [];
      list.push(def.kind);
      movesByChar.set(cid, list);
    }
  }

  for (const [cid, moveKinds] of movesByChar.entries()) {
    const c = state.dayState.characters[cid];
    if (!c || !c.onBoard || !c.alive) continue;
    const effectiveForbidden = getEffectiveForbiddenLocations(state, cid);
    const moveRes = resolveCombinedMovement(c.location, moveKinds, effectiveForbidden);
    const name = getCharacterDef(cid).nameZh;

    if (moveRes.blockedByForbidden) {
      const log = appendLog(
        state,
        'public',
        'action',
        `${name} 合成后的移动目标处于禁入区，移动被取消，停留在${getLocationNameZh(c.location)}。`,
        { characterId: cid, blockedByForbidden: true },
      );
      state = log.state;
      events.push(log.entry);
    } else if (moveRes.moved) {
      state = withCharacterUpdate(state, cid, (char) => ({
        ...char,
        location: moveRes.destination,
      }));
      const log = appendLog(
        state,
        'public',
        'action',
        `${name} 从${getLocationNameZh(c.location)}移动至${getLocationNameZh(moveRes.destination)}。`,
        { characterId: cid, from: c.location, to: moveRes.destination },
      );
      state = log.state;
      events.push(log.entry);
    } else {
      const log = appendLog(
        state,
        'public',
        'action',
        `${name} 的多向移动牌互相抵消，停留在${getLocationNameZh(c.location)}。`,
        { characterId: cid, cancelledByThreeDirections: true },
      );
      state = log.state;
      events.push(log.entry);
    }
  }

  // ---- 阶 3 前置检查：R-04 Forbid Intrigue 互消 & 语义 7 Cultist 在移动后最新位置可选忽略 ----
  const forbidIntrigueSlots = revealedSlots.filter(
    (s) => getActionCardDef(s.cardId).kind === 'forbid_intrigue',
  );

  if (forbidIntrigueSlots.length >= 2) {
    const mutualLog = appendLog(
      state,
      'public',
      'action',
      `今日全场共打出 ${forbidIntrigueSlots.length} 张「阴谋禁止」，全部阴谋禁止互相抵消失效！`,
      { forbidIntrigueCount: forbidIntrigueSlots.length, mutuallyCancelled: true },
    );
    state = mutualLog.state;
    events.push(mutualLog.entry);
  } else if (forbidIntrigueSlots.length === 1) {
    const fiSlot = forbidIntrigueSlots[0]!;
    const fiTargetKey = targetKey(fiSlot.target);
    const hasIntrigueCardOnSameTarget = revealedSlots.some((s) => {
      const k = getActionCardDef(s.cardId).kind;
      return (k === 'intrigue_plus_1' || k === 'intrigue_plus_2') && targetKey(s.target) === fiTargetKey;
    });

    if (hasIntrigueCardOnSameTarget) {
      const matchingCultist = findCultistCoveringTarget(state, fiSlot.target);
      if (matchingCultist) {
        const affectedLocation: LocationId =
          fiSlot.target.kind === 'location'
            ? fiSlot.target.locationId
            : state.dayState.characters[fiSlot.target.characterId]!.location;
        state = {
          ...state,
          dayState: {
            ...state.dayState,
            pendingDecision: {
              kind: 'cultist_ignore_forbid_intrigue',
              actorSeat: 'mastermind',
              cultistCharacterId: matchingCultist,
              affectedLocation,
            },
          },
        };
        const priv = appendLog(
          state,
          'mastermind_only',
          'ability',
          `邪教徒（${getCharacterDef(matchingCultist).nameZh}）与有效的「阴谋禁止」同在${getLocationNameZh(affectedLocation)}，等待剧作家决定是否忽略该阴谋禁止。`,
        );
        return { state: priv.state, events: [...events, priv.entry] };
      }
    }
  }

  const finalRes = finishCardResolveStage3And4(state, false);
  return {
    state: finalRes.state,
    events: [...events, ...finalRes.events],
  };
}

function findCultistCoveringTarget(
  state: EngineMatchState,
  target: ActionCardTarget,
): CharacterId | undefined {
  for (const cid of state.secretScenario.castCharacterIds) {
    const c = state.dayState.characters[cid];
    if (!c || !c.onBoard || !c.alive) continue;
    if (getOriginalRole(state.secretScenario, cid) !== 'cultist') continue;

    if (target.kind === 'location') {
      if (isLocationCoveredByMastermindRole(state, cid, target.locationId)) {
        return cid;
      }
    } else {
      const targetChar = state.dayState.characters[target.characterId];
      if (targetChar && targetChar.onBoard && targetChar.alive) {
        if (isCharacterCoveredByMastermindRole(state, cid, target.characterId)) {
          return cid;
        }
      }
    }
  }
  return undefined;
}

export function handleResolveCultistForbidIntrigue(
  initialState: EngineMatchState,
  actorSeat: string,
  ignore: boolean,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  if (actorSeat !== 'mastermind') {
    throw new Error('仅剧作家可决定是否发动邪教徒能力忽略阴谋禁止');
  }
  const pending = initialState.dayState.pendingDecision;
  if (!pending || pending.kind !== 'cultist_ignore_forbid_intrigue') {
    throw new Error('当前没有待决的邪教徒忽略阴谋禁止选择');
  }

  const { pendingDecision: _cleared, ...restDay } = initialState.dayState;
  let state: EngineMatchState = {
    ...initialState,
    dayState: restDay,
  };
  const events: AuditLogEntry[] = [];

  if (ignore) {
    const priv = appendLog(
      state,
      'mastermind_only',
      'ability',
      `剧作家选择触发邪教徒（${getCharacterDef(pending.cultistCharacterId).nameZh}）能力，忽略${getLocationNameZh(pending.affectedLocation)}及同地角色上的「阴谋禁止」。`,
    );
    state = priv.state;
    events.push(priv.entry);
  }

  const finished = finishCardResolveStage3And4(state, ignore);
  return {
    state: finished.state,
    events: [...events, ...finished.events],
  };
}

function finishCardResolveStage3And4(
  initialState: EngineMatchState,
  cultistIgnoredForbidIntrigue: boolean,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  let state = initialState;
  const events: AuditLogEntry[] = [];
  const slots = state.dayState.placedCards;

  // ---- 阶 3：汇总有效禁止牌 ----
  const forbidMoveTargets = new Set<string>();
  const forbidParanoiaTargets = new Set<string>();
  const forbidGoodwillTargets = new Set<string>();
  const forbidIntrigueSlots = slots.filter(
    (s) => getActionCardDef(s.cardId).kind === 'forbid_intrigue',
  );
  const forbidIntrigueTargets = new Set<string>();

  if (forbidIntrigueSlots.length === 1 && !cultistIgnoredForbidIntrigue) {
    forbidIntrigueTargets.add(targetKey(forbidIntrigueSlots[0]!.target));
  }

  for (const slot of slots) {
    const kind = getActionCardDef(slot.cardId).kind;
    const tKey = targetKey(slot.target);
    if (kind === 'forbid_movement' && slot.target.kind === 'character') {
      forbidMoveTargets.add(tKey);
    } else if (kind === 'forbid_paranoia' && slot.target.kind === 'character') {
      forbidParanoiaTargets.add(tKey);
    } else if (kind === 'forbid_goodwill' && slot.target.kind === 'character') {
      forbidGoodwillTargets.add(tKey);
    }
  }

  // ---- 阶 4：结算所有剩余效果牌 ----
  const slotsByTargetKey = new Map<string, PlacedActionCard[]>();
  for (const slot of slots) {
    const tKey = targetKey(slot.target);
    const list = slotsByTargetKey.get(tKey) ?? [];
    list.push(slot);
    slotsByTargetKey.set(tKey, list);
  }

  const cancelledSlotIds = new Set<string>();

  for (const [tKey, targetSlots] of slotsByTargetKey.entries()) {
    const firstTarget = targetSlots[0]!.target;

    if (firstTarget.kind === 'location') {
      const locId = firstTarget.locationId;
      let totalIntrigue = 0;
      for (const slot of targetSlots) {
        const kind = getActionCardDef(slot.cardId).kind;
        if (kind === 'intrigue_plus_1' || kind === 'intrigue_plus_2') {
          if (forbidIntrigueTargets.has(tKey)) {
            cancelledSlotIds.add(slot.slotId);
          } else {
            totalIntrigue += kind === 'intrigue_plus_2' ? 2 : 1;
          }
        }
      }
      if (totalIntrigue > 0) {
        const adj = adjustLocationIntrigue(state, locId, totalIntrigue);
        state = adj.state;
        const pub = appendLog(
          state,
          'public',
          'action',
          `${getLocationNameZh(locId)} 增加了 ${totalIntrigue} 点阴谋（当前：${adj.newValue}）。`,
          { locationId: locId, tokenType: 'intrigue', delta: totalIntrigue },
        );
        state = pub.state;
        events.push(pub.entry);
      }
      continue;
    }

    // 角色目标
    const cid = firstTarget.characterId;
    const charState = state.dayState.characters[cid];
    if (!charState || !charState.onBoard || !charState.alive) {
      continue;
    }
    const charName = getCharacterDef(cid).nameZh;
    const isTimeTraveler = getOriginalRole(state.secretScenario, cid) === 'time_traveler';

    if (forbidMoveTargets.has(tKey)) {
      for (const slot of targetSlots) {
        if (isMoveCardKind(getActionCardDef(slot.cardId).kind)) {
          cancelledSlotIds.add(slot.slotId);
        }
      }
    }

    // 4a. 阴谋增加
    let intrigueAdd = 0;
    for (const slot of targetSlots) {
      const kind = getActionCardDef(slot.cardId).kind;
      if (kind === 'intrigue_plus_1' || kind === 'intrigue_plus_2') {
        if (forbidIntrigueTargets.has(tKey)) {
          cancelledSlotIds.add(slot.slotId);
        } else {
          intrigueAdd += kind === 'intrigue_plus_2' ? 2 : 1;
        }
      }
    }
    if (intrigueAdd > 0) {
      const adj = adjustCharacterToken(state, cid, 'intrigue', intrigueAdd);
      state = adj.state;
      const pub = appendLog(
        state,
        'public',
        'action',
        `${charName} 增加了 ${intrigueAdd} 点阴谋（当前：${adj.newValue}）。`,
        { characterId: cid, tokenType: 'intrigue', delta: intrigueAdd },
      );
      state = pub.state;
      events.push(pub.entry);
    }

    // 4b. 好感增加（时间旅行者强制无视 Forbid Goodwill）
    const goodwillForbidden = forbidGoodwillTargets.has(tKey) && !isTimeTraveler;
    if (forbidGoodwillTargets.has(tKey) && isTimeTraveler) {
      const hasGoodwillCard = targetSlots.some((s) => {
        const k = getActionCardDef(s.cardId).kind;
        return k === 'goodwill_plus_1' || k === 'goodwill_plus_2';
      });
      if (hasGoodwillCard) {
        const priv = appendLog(
          state,
          'mastermind_only',
          'ability',
          `${charName}（时间旅行者）强制忽略了自身上的「友好禁止」。`,
        );
        state = priv.state;
        events.push(priv.entry);
      }
    }
    let goodwillAdd = 0;
    for (const slot of targetSlots) {
      const kind = getActionCardDef(slot.cardId).kind;
      if (kind === 'goodwill_plus_1' || kind === 'goodwill_plus_2') {
        if (goodwillForbidden) {
          cancelledSlotIds.add(slot.slotId);
        } else {
          goodwillAdd += kind === 'goodwill_plus_2' ? 2 : 1;
        }
      }
    }
    if (goodwillAdd > 0) {
      const adj = adjustCharacterToken(state, cid, 'goodwill', goodwillAdd);
      state = adj.state;
      const pub = appendLog(
        state,
        'public',
        'action',
        `${charName} 增加了 ${goodwillAdd} 点好感（当前：${adj.newValue}）。`,
        { characterId: cid, tokenType: 'goodwill', delta: goodwillAdd },
      );
      state = pub.state;
      events.push(pub.entry);
    }

    // 4c. 不安增减（严格落实 R-03：先算全部 +1，再算全部 -1，下限 0）
    const paranoiaForbidden = forbidParanoiaTargets.has(tKey);
    let paranoiaPlusCount = 0;
    let paranoiaMinusCount = 0;
    for (const slot of targetSlots) {
      const kind = getActionCardDef(slot.cardId).kind;
      if (kind === 'paranoia_plus_1') {
        if (paranoiaForbidden) {
          cancelledSlotIds.add(slot.slotId);
        } else {
          paranoiaPlusCount += 1;
        }
      } else if (kind === 'paranoia_minus_1') {
        if (paranoiaForbidden) {
          cancelledSlotIds.add(slot.slotId);
        } else {
          paranoiaMinusCount += 1;
        }
      }
    }
    const beforeParanoia = state.dayState.characters[cid]!.paranoia;
    if (paranoiaPlusCount > 0) {
      state = adjustCharacterToken(state, cid, 'paranoia', paranoiaPlusCount).state;
    }
    if (paranoiaMinusCount > 0) {
      state = adjustCharacterToken(state, cid, 'paranoia', -paranoiaMinusCount).state;
    }
    const afterParanoia = state.dayState.characters[cid]!.paranoia;
    if (paranoiaPlusCount > 0 || paranoiaMinusCount > 0) {
      const pub = appendLog(
        state,
        'public',
        'action',
        `${charName} 的不安由 ${beforeParanoia} 变为 ${afterParanoia}。`,
        {
          characterId: cid,
          tokenType: 'paranoia',
          before: beforeParanoia,
          after: afterParanoia,
          plusCount: paranoiaPlusCount,
          minusCount: paranoiaMinusCount,
        },
      );
      state = pub.state;
      events.push(pub.entry);
    }
  }

  // ---- 收牌与 <once per loop> 耗尽归档 ----
  const exhaustedSet = new Set<ActionCardId>(state.loopState.exhaustedCardIds);
  const resolvedSnapshots: ResolvedCardSnapshot[] = [];

  for (const slot of slots) {
    const def = getActionCardDef(slot.cardId);
    if (def.oncePerLoop) {
      exhaustedSet.add(slot.cardId);
    }
    resolvedSnapshots.push({
      slotId: slot.slotId,
      ownerDeckId: slot.ownerDeckId,
      target: slot.target,
      cardId: slot.cardId,
      cardKind: def.kind,
      cancelled: cancelledSlotIds.has(slot.slotId),
      exhausted: def.oncePerLoop,
    });
  }

  state = {
    ...state,
    loopState: {
      ...state.loopState,
      exhaustedCardIds: Array.from(exhaustedSet),
    },
    dayState: {
      ...state.dayState,
      phase: 'mastermind_abilities',
      placedCards: [],
      lastResolvedCards: resolvedSnapshots,
    },
  };

  const nextPhaseLog = appendLog(
    state,
    'public',
    'system',
    '行动牌结算完毕，进入剧作家能力阶段。',
  );
  return {
    state: nextPhaseLog.state,
    events: [...events, nextPhaseLog.entry],
  };
}
