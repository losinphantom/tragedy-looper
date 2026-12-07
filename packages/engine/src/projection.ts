import { DECK_IDS, type DeckId, type ViewerSeatId } from '@tragedy-looper/shared';
import { getActionCardDef, getTragedySetDef } from './catalog.js';
import { getAvailableCardsForDeck } from './helpers.js';
import { getLegalActions } from './legal-actions.js';
import type {
  EngineMatchState,
  PendingDecision,
  ProjectedDayState,
  ProjectedDeckHandView,
  ProjectedMatchView,
  ProjectedPlacedActionCard,
  PublicPendingDecision,
  PublicScriptSummary,
} from './types.js';

// ============================================================================
// 服务端严格视角裁剪（零泄密生死红线：逐字段白名单构造，严禁使用对象全量展开）
// ============================================================================

function buildPublicScriptSummary(state: EngineMatchState): PublicScriptSummary {
  const s = state.secretScenario;
  const tragedySet = getTragedySetDef(s.tragedySetId);
  return {
    scriptId: s.scriptId,
    tragedySetId: s.tragedySetId,
    allowFinalGuess: tragedySet.allowFinalGuess,
    maxLoops: state.loopState.maxLoops,
    daysPerLoop: state.loopState.daysPerLoop,
    castCharacterIds: [...s.castCharacterIds],
    entersOnLoopByCharacter: { ...s.entersOnLoopByCharacter },
    ...(s.bossTurf !== undefined ? { bossTurf: s.bossTurf } : {}),
    // 严格只保留 day 与 incidentId，物理裁剪 culpritId！
    scheduledIncidents: s.scheduledIncidents.map((inc) => ({
      day: inc.day,
      incidentId: inc.incidentId,
    })),
    removedMastermindCardIds: [...s.removedMastermindCardIds],
    specialRules: [...s.specialRules],
  };
}

function projectPlacedCards(
  state: EngineMatchState,
  viewerSeat: ViewerSeatId,
): readonly ProjectedPlacedActionCard[] {
  const isMastermind = viewerSeat === 'mastermind';
  return state.dayState.placedCards.map((slot) => {
    const isOwner =
      (isMastermind && slot.ownerDeckId === 'mastermind') ||
      state.dayState.deckOwnership[slot.ownerDeckId] === viewerSeat;

    if (slot.faceUp || isOwner) {
      const def = getActionCardDef(slot.cardId);
      return {
        slotId: slot.slotId,
        ownerDeckId: slot.ownerDeckId,
        target: slot.target,
        faceUp: slot.faceUp,
        cardId: slot.cardId,
        cardKind: def.kind,
      };
    }

    // 暗置且非己方：物理上不存在 cardId 与 cardKind 键
    return {
      slotId: slot.slotId,
      ownerDeckId: slot.ownerDeckId,
      target: slot.target,
      faceUp: false,
    };
  });
}

function projectPendingDecision(
  state: EngineMatchState,
  viewerSeat: ViewerSeatId,
): PendingDecision | PublicPendingDecision | undefined {
  const pending = state.dayState.pendingDecision;
  if (!pending) {
    return undefined;
  }
  if (viewerSeat === 'mastermind') {
    return pending;
  }
  // 3 人局领袖交接牌组是公开主角决策，主角与观众可见
  if (pending.kind === 'transfer_deck_to_next_leader') {
    return {
      kind: 'transfer_deck_to_next_leader',
      actorSeat: pending.actorSeat,
      nextLeaderSeat: pending.nextLeaderSeat,
      transferableDeckIds: [...pending.transferableDeckIds],
    };
  }
  // 其余剧作家私有决策全部脱敏为中立公开等待占位，零泄露身份/凶手/候选支线！
  return {
    kind: 'waiting_for_mastermind',
    phase: state.dayState.phase,
  };
}

function projectHands(
  state: EngineMatchState,
  viewerSeat: ViewerSeatId,
): Readonly<Record<DeckId, ProjectedDeckHandView>> {
  const exhaustedByDeck = new Map<DeckId, ReturnType<typeof getAvailableCardsForDeck>[number][]>();
  for (const deckId of DECK_IDS) {
    exhaustedByDeck.set(deckId, []);
  }
  for (const cardId of state.loopState.exhaustedCardIds) {
    const def = getActionCardDef(cardId);
    exhaustedByDeck.get(def.deckId)?.push(cardId);
  }

  const hands = {} as Record<DeckId, ProjectedDeckHandView>;
  for (const deckId of DECK_IDS) {
    const ownerSeat = state.dayState.deckOwnership[deckId];
    const available = getAvailableCardsForDeck(state, deckId);
    const exhaustedCardIds = exhaustedByDeck.get(deckId) ?? [];

    // 仅该牌组控制者可见具体可用手牌 ID；他人与观众仅见手牌张数与公开耗尽牌
    if (viewerSeat === ownerSeat) {
      hands[deckId] = {
        deckId,
        ownerSeat,
        availableCount: available.length,
        exhaustedCardIds,
        availableCardIds: available,
      };
    } else {
      hands[deckId] = {
        deckId,
        ownerSeat,
        availableCount: available.length,
        exhaustedCardIds,
      };
    }
  }
  return hands;
}

/**
 * 服务端强类型视角裁剪：
 * - 主角与观众视图物理移除 secretScenario、undoStack、他人未翻开牌面、他人手牌内容、
 *   mastermind_only 日志、usedMastermindAbilitiesToday、dayEndResolvedSerialKillers 与剧作家私有待决载荷。
 */
export function projectView(
  state: EngineMatchState,
  viewerSeat: ViewerSeatId,
): ProjectedMatchView {
  const isMastermind = viewerSeat === 'mastermind';
  const projectedPending = projectPendingDecision(state, viewerSeat);

  const projectedDayState: ProjectedDayState = {
    currentDay: state.dayState.currentDay,
    phase: state.dayState.phase,
    leaderSeat: state.dayState.leaderSeat,
    ...(state.dayState.activeProtagonistTurnSeat !== undefined
      ? { activeProtagonistTurnSeat: state.dayState.activeProtagonistTurnSeat }
      : {}),
    deckOwnership: { ...state.dayState.deckOwnership },
    locationIntrigue: { ...state.dayState.locationIntrigue },
    characters: { ...state.dayState.characters },
    placedCards: projectPlacedCards(state, viewerSeat),
    lastResolvedCards: [...state.dayState.lastResolvedCards],
    incidentRecords: { ...state.dayState.incidentRecords },
    ...(projectedPending !== undefined ? { pendingDecision: projectedPending } : {}),
    ...(isMastermind
      ? { usedMastermindAbilitiesToday: [...state.dayState.usedMastermindAbilitiesToday] }
      : {}),
  };

  const projectedLoopState = isMastermind
    ? state.loopState
    : {
        ...state.loopState,
        // 严禁向主角/观众泄露剧作家隐藏剧情的每轮限一次使用记录（如 plot:an_unsettling_rumor）
        usedOncePerLoopAbilities: state.loopState.usedOncePerLoopAbilities.filter(
          (key) => !key.startsWith('plot:'),
        ),
      };

  return {
    matchId: state.matchId,
    viewerSeat,
    mode: state.mode,
    playerCount: state.playerCount,
    tableTalk: state.tableTalk,
    gmOverrideEnabled: state.gmOverrideEnabled,
    publicScript: buildPublicScriptSummary(state),
    ...(isMastermind ? { secretScenario: state.secretScenario } : {}),
    loopState: projectedLoopState,
    dayState: projectedDayState,
    hands: projectHands(state, viewerSeat),
    auditLog: isMastermind
      ? state.auditLog
      : state.auditLog.filter((entry) => entry.visibility === 'public'),
    canUndo:
      isMastermind &&
      (state.mode === 'manual' || state.gmOverrideEnabled) &&
      state.undoStack.length > 0,
    legalActions: getLegalActions(state, viewerSeat),
  };
}
