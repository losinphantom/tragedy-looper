import {
  PROTAGONIST_DECK_IDS,
  type ActionCardId,
  type CharacterId,
  type DeckId,
  type LocationId,
  type ProtagonistDeckId,
  type ProtagonistSeatId,
} from '@tragedy-looper/shared';
import {
  createMatch,
  getAvailableCardsForDeck,
  reduce,
  type ActionCardTarget,
  type CreateMatchOptions,
  type EngineAction,
  type EngineMatchState,
} from '../index.js';

/** 顺序执行一组动作并返回最终状态与累计事件 */
export function applyActions(
  initialState: EngineMatchState,
  actions: readonly EngineAction[],
): { state: EngineMatchState; events: ReturnType<typeof reduce>['events'][number][] } {
  let state = initialState;
  const events: ReturnType<typeof reduce>['events'][number][] = [];
  for (const action of actions) {
    const res = reduce(state, action);
    state = res.nextState;
    events.push(...res.events);
  }
  return { state, events };
}

/** 单步执行并返回 nextState */
export function step(state: EngineMatchState, action: EngineAction): EngineMatchState {
  return reduce(state, action).nextState;
}

export interface PlannedCardPlay {
  readonly deckId: DeckId;
  readonly cardId: ActionCardId;
  readonly target: ActionCardTarget;
}

/**
 * 驱动当日步骤 ②③（剧作家盖 3 张 + 主角按顺时针盖 3 张），
 * 自动按当前 deckOwnership 分配 actorSeat，直至进入 card_resolve（或跳过进入 mastermind_abilities）。
 */
export function playAllCardsForDay(
  initialState: EngineMatchState,
  mastermindPlays: readonly { readonly cardId: ActionCardId; readonly target: ActionCardTarget }[],
  protagonistPlaysByDeck: Readonly<
    Record<ProtagonistDeckId, { readonly cardId: ActionCardId; readonly target: ActionCardTarget }>
  >,
): EngineMatchState {
  let state = initialState;
  for (const play of mastermindPlays) {
    state = step(state, {
      type: 'place_card',
      actorSeat: 'mastermind',
      deckId: 'mastermind',
      cardId: play.cardId,
      target: play.target,
    });
  }

  // 按引擎计算的 activeProtagonistTurnSeat 顺时针完成全部 3 副主角牌组出牌
  let guard = 0;
  while (state.dayState.phase === 'protagonists_play' && guard < 10) {
    guard += 1;
    const activeSeat = state.dayState.activeProtagonistTurnSeat;
    if (!activeSeat) {
      break;
    }
    const placedDecks = new Set(state.dayState.placedCards.map((s) => s.ownerDeckId));
    const ownedDeck = PROTAGONIST_DECK_IDS.find(
      (d) => state.dayState.deckOwnership[d] === activeSeat && !placedDecks.has(d),
    );
    if (!ownedDeck) {
      break;
    }
    const planned = protagonistPlaysByDeck[ownedDeck];
    state = step(state, {
      type: 'place_card',
      actorSeat: activeSeat,
      deckId: ownedDeck,
      cardId: planned.cardId,
      target: planned.target,
    });
  }

  return state;
}

/**
 * 用无副作用的虚张声势牌（把非阴谋牌盖在地点上）快速跑完当日步骤 ②③，推进到 mastermind_abilities。
 * 注意：绝不消耗任何 oncePerLoop 牌。
 */
export function playBluffCardsToMastermindAbilities(
  initialState: EngineMatchState,
): EngineMatchState {
  const mmCandidates: readonly ActionCardId[] = [
    'mm_paranoia_plus_1_a',
    'mm_paranoia_plus_1_b',
    'mm_paranoia_minus_1',
    'mm_forbid_paranoia',
    'mm_move_vertical',
    'mm_move_horizontal',
  ];
  const mmAvail = getAvailableCardsForDeck(initialState, 'mastermind');
  const mmChosen = mmCandidates.filter((id) => mmAvail.includes(id)).slice(0, 3);

  const locs: readonly LocationId[] = ['hospital', 'shrine', 'city'];
  const mmPlays = mmChosen.map((cardId, idx) => ({
    cardId,
    target: { kind: 'location' as const, locationId: locs[idx]! },
  }));

  const heroPlays: Record<
    ProtagonistDeckId,
    { readonly cardId: ActionCardId; readonly target: ActionCardTarget }
  > = {
    deck_0: {
      cardId: 'deck0_goodwill_plus_1',
      target: { kind: 'location', locationId: 'hospital' },
    },
    deck_1: {
      cardId: 'deck1_goodwill_plus_1',
      target: { kind: 'location', locationId: 'shrine' },
    },
    deck_2: {
      cardId: 'deck2_goodwill_plus_1',
      target: { kind: 'location', locationId: 'city' },
    },
  };

  return playAllCardsForDay(initialState, mmPlays, heroPlays);
}

/** 从 mastermind_abilities 空过推进到 goodwill_abilities */
export function advanceToGoodwillAbilities(initialState: EngineMatchState): EngineMatchState {
  let state = initialState;
  if (state.dayState.phase === 'mastermind_play') {
    state = playBluffCardsToMastermindAbilities(state);
  }
  if (state.dayState.phase === 'mastermind_abilities') {
    state = step(state, { type: 'end_mastermind_abilities', actorSeat: 'mastermind' });
  }
  return state;
}

/** 空过一整天（默认自动处理 3 人局换领袖牌组移交与可跳过夜间可选能力） */
export function runQuietDay(
  initialState: EngineMatchState,
  options?: {
    readonly skipDayEndOptional?: boolean;
    readonly transferDeckId?: ProtagonistDeckId;
  },
): EngineMatchState {
  let state = advanceToGoodwillAbilities(initialState);
  if (state.loopState.status !== 'playing') return state;

  if (state.dayState.phase === 'goodwill_abilities') {
    state = step(state, {
      type: 'end_goodwill_abilities',
      actorSeat: state.dayState.leaderSeat,
    });
  }
  if (state.loopState.status !== 'playing') return state;

  if (state.dayState.pendingDecision?.kind === 'transfer_deck_to_next_leader') {
    const pending = state.dayState.pendingDecision;
    state = step(state, {
      type: 'transfer_deck_to_next_leader',
      actorSeat: pending.actorSeat,
      deckId: options?.transferDeckId ?? pending.transferableDeckIds[0]!,
    });
  }
  if (state.loopState.status !== 'playing') return state;

  if (
    options?.skipDayEndOptional !== false &&
    state.dayState.pendingDecision?.kind === 'resolve_day_end_optional'
  ) {
    state = step(state, {
      type: 'resolve_day_end_ability',
      actorSeat: 'mastermind',
      choice: 'skip',
    });
  }

  return state;
}

/** 借助 GM Override 在测试中快速构造盘面状态，然后自动关闭 GM Override */
export function setupBoardViaGm(
  initialState: EngineMatchState,
  mutator: (state: EngineMatchState) => EngineMatchState,
): EngineMatchState {
  const wasEnabled = initialState.gmOverrideEnabled;
  let state = wasEnabled
    ? initialState
    : step(initialState, { type: 'toggle_gm_override', actorSeat: 'mastermind', enabled: true });
  state = mutator(state);
  if (!wasEnabled) {
    state = step(state, { type: 'toggle_gm_override', actorSeat: 'mastermind', enabled: false });
  }
  return state;
}

/** 构造便捷自定义测试局（默认 Basic Tragedy 4 人 auto 模式） */
export function makeCustomMatch(
  overrides: Partial<CreateMatchOptions> & {
    readonly secretScenario: NonNullable<CreateMatchOptions['secretScenario']>;
  },
): EngineMatchState {
  return createMatch({
    matchId: 'test-match',
    mode: 'auto',
    playerCount: 4,
    maxLoops: 4,
    daysPerLoop: 4,
    ...overrides,
  });
}

/** 断言所有主角牌组归属总数为 3 且无重复 */
export function getSeatDeckCount(state: EngineMatchState, seat: ProtagonistSeatId): number {
  return PROTAGONIST_DECK_IDS.filter((d) => state.dayState.deckOwnership[d] === seat).length;
}

/** 辅助在测试中直接获取角色状态（断定存在） */
export function charOf(state: EngineMatchState, id: CharacterId) {
  const c = state.dayState.characters[id];
  if (!c) {
    throw new Error(`角色 ${id} 不在当前对局中`);
  }
  return c;
}
