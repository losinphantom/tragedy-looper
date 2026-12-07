import { describe, expect, it } from 'vitest';
import {
  createMatch,
  getAvailableCardsForDeck,
  getLegalActions,
  reduce,
  resolveCombinedMovement,
  type LocationId,
} from '../index.js';
import {
  advanceToGoodwillAbilities,
  charOf,
  getSeatDeckCount,
  makeCustomMatch,
  playAllCardsForDay,
  playBluffCardsToMastermindAbilities,
  setupBoardViaGm,
  step,
} from './helpers.js';

describe('R-01：每日 9 步流转与 2/3/4 人牌组解耦', () => {
  it('2 人局：唯一主角控全部 3 副牌组，同目标不可叠放两副主角牌，领袖恒为 protagonist_1', () => {
    let state = createMatch({
      matchId: 'r01-2p',
      mode: 'auto',
      playerCount: 2,
      scriptId: 'script_01_first_script',
    });

    expect(state.dayState.phase).toBe('mastermind_play');
    expect(state.dayState.leaderSeat).toBe('protagonist_1');
    expect(getSeatDeckCount(state, 'protagonist_1')).toBe(3);

    // 剧作家盖 3 张牌后进入主角阶段
    state = step(state, {
      type: 'place_card',
      actorSeat: 'mastermind',
      deckId: 'mastermind',
      cardId: 'mm_paranoia_plus_1_a',
      target: { kind: 'location', locationId: 'hospital' },
    });
    state = step(state, {
      type: 'place_card',
      actorSeat: 'mastermind',
      deckId: 'mastermind',
      cardId: 'mm_paranoia_plus_1_b',
      target: { kind: 'location', locationId: 'shrine' },
    });
    state = step(state, {
      type: 'place_card',
      actorSeat: 'mastermind',
      deckId: 'mastermind',
      cardId: 'mm_paranoia_minus_1',
      target: { kind: 'location', locationId: 'city' },
    });
    expect(state.dayState.phase).toBe('protagonists_play');
    expect(state.dayState.activeProtagonistTurnSeat).toBe('protagonist_1');

    // 主角可以叠放在剧作家目标 hospital 上
    state = step(state, {
      type: 'place_card',
      actorSeat: 'protagonist_1',
      deckId: 'deck_0',
      cardId: 'deck0_goodwill_plus_1',
      target: { kind: 'location', locationId: 'hospital' },
    });

    // 即使是同一个人类玩家（2 人局），deck_1 也严禁叠放在 deck_0 已占用的 hospital 上
    expect(() =>
      reduce(state, {
        type: 'place_card',
        actorSeat: 'protagonist_1',
        deckId: 'deck_1',
        cardId: 'deck1_goodwill_plus_1',
        target: { kind: 'location', locationId: 'hospital' },
      }),
    ).toThrow(/不能与其他主角牌组叠放/);

    // 放完 deck_1 与 deck_2 后自动翻牌结算并进入 mastermind_abilities
    state = step(state, {
      type: 'place_card',
      actorSeat: 'protagonist_1',
      deckId: 'deck_1',
      cardId: 'deck1_goodwill_plus_1',
      target: { kind: 'location', locationId: 'shrine' },
    });
    state = step(state, {
      type: 'place_card',
      actorSeat: 'protagonist_1',
      deckId: 'deck_2',
      cardId: 'deck2_goodwill_plus_1',
      target: { kind: 'location', locationId: 'city' },
    });
    expect(state.dayState.phase).toBe('mastermind_abilities');

    state = step(state, { type: 'end_mastermind_abilities', actorSeat: 'mastermind' });
    expect(state.dayState.phase).toBe('goodwill_abilities');

    state = step(state, { type: 'end_goodwill_abilities', actorSeat: 'protagonist_1' });
    // 第 1 天无事件、2 人局无需移交牌组、夜间无触发 -> 推进至第 2 天 mastermind_play，领袖不变
    expect(state.dayState.currentDay).toBe(2);
    expect(state.dayState.phase).toBe('mastermind_play');
    expect(state.dayState.leaderSeat).toBe('protagonist_1');
    expect(getSeatDeckCount(state, 'protagonist_1')).toBe(3);
  });

  it('3 人局：领袖控 2 副，步骤 8 换领袖严格先于步骤 9 day_end 执行并同步移交 1 副牌组', () => {
    // 构造一个首日夜间就会触发连环杀手杀关键人物结束轮回的盘面，验证步骤 8 严格先于步骤 9！
    let state = makeCustomMatch({
      playerCount: 3,
      secretScenario: {
        scriptId: 'r01-3p-order',
        tragedySetId: 'basic_tragedy',
        mainPlotId: 'murder_plan',
        subplotIds: ['the_hidden_freak', 'threads_of_fate'],
        castCharacterIds: ['girl_student', 'shrine_maiden', 'office_worker', 'doctor', 'nurse'],
        hiddenRolesByCharacter: {
          girl_student: 'key_person',
          shrine_maiden: 'serial_killer',
          office_worker: 'killer',
          doctor: 'brain',
          nurse: 'friend',
        },
        entersOnLoopByCharacter: {},
        scheduledIncidents: [],
        incidentCulpritsByDay: {},
        removedMastermindCardIds: [],
        specialRules: [],
      },
    });

    expect(state.dayState.leaderSeat).toBe('protagonist_1');
    expect(getSeatDeckCount(state, 'protagonist_1')).toBe(2);
    expect(getSeatDeckCount(state, 'protagonist_2')).toBe(1);

    // 将 girl_student 移到 shrine 与连环杀手 shrine_maiden 独处
    state = setupBoardViaGm(state, (s) =>
      step(s, {
        type: 'gm_override_move_character',
        actorSeat: 'mastermind',
        characterId: 'girl_student',
        locationId: 'shrine',
      }),
    );

    // 按顺时针顺序，必须先由 protagonist_1 出完 2 副，再轮到 protagonist_2
    state = step(state, {
      type: 'place_card',
      actorSeat: 'mastermind',
      deckId: 'mastermind',
      cardId: 'mm_paranoia_plus_1_a',
      target: { kind: 'location', locationId: 'hospital' },
    });
    state = step(state, {
      type: 'place_card',
      actorSeat: 'mastermind',
      deckId: 'mastermind',
      cardId: 'mm_paranoia_plus_1_b',
      target: { kind: 'location', locationId: 'shrine' },
    });
    state = step(state, {
      type: 'place_card',
      actorSeat: 'mastermind',
      deckId: 'mastermind',
      cardId: 'mm_paranoia_minus_1',
      target: { kind: 'location', locationId: 'city' },
    });

    // 非当前顺位的 protagonist_2 不得抢先出牌
    expect(() =>
      reduce(state, {
        type: 'place_card',
        actorSeat: 'protagonist_2',
        deckId: 'deck_2',
        cardId: 'deck2_goodwill_plus_1',
        target: { kind: 'location', locationId: 'city' },
      }),
    ).toThrow(/顺时针顺序/);

    state = step(state, {
      type: 'place_card',
      actorSeat: 'protagonist_1',
      deckId: 'deck_0',
      cardId: 'deck0_goodwill_plus_1',
      target: { kind: 'location', locationId: 'hospital' },
    });
    state = step(state, {
      type: 'place_card',
      actorSeat: 'protagonist_1',
      deckId: 'deck_1',
      cardId: 'deck1_goodwill_plus_1',
      target: { kind: 'location', locationId: 'shrine' },
    });
    // 顺位已交给 protagonist_2，protagonist_1 不可再撤回
    expect(state.dayState.activeProtagonistTurnSeat).toBe('protagonist_2');
    expect(() =>
      reduce(state, {
        type: 'unplace_card',
        actorSeat: 'protagonist_1',
        slotId: state.dayState.placedCards.find((s) => s.ownerDeckId === 'deck_0')!.slotId,
      }),
    ).toThrow(/不可再撤回/);

    state = step(state, {
      type: 'place_card',
      actorSeat: 'protagonist_2',
      deckId: 'deck_2',
      cardId: 'deck2_goodwill_plus_1',
      target: { kind: 'location', locationId: 'city' },
    });

    state = step(state, { type: 'end_mastermind_abilities', actorSeat: 'mastermind' });
    state = step(state, { type: 'end_goodwill_abilities', actorSeat: 'protagonist_1' });

    // 关键校验：进入步骤 8 switch_leader，girl_student 此时仍然存活（day_end 尚未结算！）
    expect(state.dayState.phase).toBe('switch_leader');
    expect(charOf(state, 'girl_student').alive).toBe(true);
    expect(state.dayState.pendingDecision?.kind).toBe('transfer_deck_to_next_leader');
    expect(getLegalActions(state, 'protagonist_1')).toEqual(['transfer_deck_to_next_leader']);

    // 非原领袖不可操作移交，且不可移交不属于自己的牌组
    expect(() =>
      reduce(state, {
        type: 'transfer_deck_to_next_leader',
        actorSeat: 'protagonist_2',
        deckId: 'deck_0',
      }),
    ).toThrow(/仅当前领袖/);
    expect(() =>
      reduce(state, {
        type: 'transfer_deck_to_next_leader',
        actorSeat: 'protagonist_1',
        deckId: 'deck_2',
      }),
    ).toThrow(/不属于当前领袖/);

    // 移交 deck_1 给 protagonist_2 后，才进入步骤 9 day_end 并触发连环杀手击杀关键人物
    state = step(state, {
      type: 'transfer_deck_to_next_leader',
      actorSeat: 'protagonist_1',
      deckId: 'deck_1',
    });
    expect(state.dayState.leaderSeat).toBe('protagonist_2');
    expect(getSeatDeckCount(state, 'protagonist_2')).toBe(2);
    expect(getSeatDeckCount(state, 'protagonist_1')).toBe(1);
    expect(charOf(state, 'girl_student').alive).toBe(false);
    expect(state.loopState.status).toBe('time_spiral');
  });

  it('4 人局：各控 1 副牌组、同格不可叠 2 张剧作家牌、顺时针轮转领袖', () => {
    let state = createMatch({
      matchId: 'r01-4p',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_01_first_script',
    });

    expect(state.dayState.deckOwnership).toEqual({
      mastermind: 'mastermind',
      deck_0: 'protagonist_1',
      deck_1: 'protagonist_2',
      deck_2: 'protagonist_3',
    });

    // 剧作家同格严禁叠放 2 张
    state = step(state, {
      type: 'place_card',
      actorSeat: 'mastermind',
      deckId: 'mastermind',
      cardId: 'mm_paranoia_plus_1_a',
      target: { kind: 'character', characterId: 'boy_student' },
    });
    expect(() =>
      reduce(state, {
        type: 'place_card',
        actorSeat: 'mastermind',
        deckId: 'mastermind',
        cardId: 'mm_paranoia_plus_1_b',
        target: { kind: 'character', characterId: 'boy_student' },
      }),
    ).toThrow(/不能在同一目标/);

    // 放满 3 张后主角按 p1 -> p2 -> p3 顺时针出牌
    state = step(state, {
      type: 'place_card',
      actorSeat: 'mastermind',
      deckId: 'mastermind',
      cardId: 'mm_paranoia_plus_1_b',
      target: { kind: 'location', locationId: 'shrine' },
    });
    state = step(state, {
      type: 'place_card',
      actorSeat: 'mastermind',
      deckId: 'mastermind',
      cardId: 'mm_paranoia_minus_1',
      target: { kind: 'location', locationId: 'city' },
    });

    // 剧作家盖牌结束后不可撤回剧作家牌
    expect(() =>
      reduce(state, {
        type: 'unplace_card',
        actorSeat: 'mastermind',
        slotId: state.dayState.placedCards[0]!.slotId,
      }),
    ).toThrow(/已锁定/);

    expect(state.dayState.activeProtagonistTurnSeat).toBe('protagonist_1');
    state = step(state, {
      type: 'place_card',
      actorSeat: 'protagonist_1',
      deckId: 'deck_0',
      cardId: 'deck0_goodwill_plus_1',
      target: { kind: 'location', locationId: 'hospital' },
    });
    expect(state.dayState.activeProtagonistTurnSeat).toBe('protagonist_2');
    state = step(state, {
      type: 'place_card',
      actorSeat: 'protagonist_2',
      deckId: 'deck_1',
      cardId: 'deck1_goodwill_plus_1',
      target: { kind: 'location', locationId: 'shrine' },
    });
    expect(state.dayState.activeProtagonistTurnSeat).toBe('protagonist_3');
    state = step(state, {
      type: 'place_card',
      actorSeat: 'protagonist_3',
      deckId: 'deck_2',
      cardId: 'deck2_goodwill_plus_1',
      target: { kind: 'location', locationId: 'city' },
    });

    state = step(state, { type: 'end_mastermind_abilities', actorSeat: 'mastermind' });
    state = step(state, { type: 'end_goodwill_abilities', actorSeat: 'protagonist_1' });
    expect(state.dayState.currentDay).toBe(2);
    expect(state.dayState.leaderSeat).toBe('protagonist_2');
    // 4 人局换领袖牌组归属不变
    expect(state.dayState.deckOwnership).toEqual({
      mastermind: 'mastermind',
      deck_0: 'protagonist_1',
      deck_1: 'protagonist_2',
      deck_2: 'protagonist_3',
    });
  });

  it('边界回归：剧作家撤回首张暗置牌后再补放，绝不能生成重复 slotId 导致双删或错标', () => {
    let state = createMatch({
      matchId: 'r01-slotid-collision',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_01_first_script',
    });

    // 剧作家放第 1 张和第 2 张
    state = step(state, {
      type: 'place_card',
      actorSeat: 'mastermind',
      deckId: 'mastermind',
      cardId: 'mm_paranoia_plus_1_a',
      target: { kind: 'location', locationId: 'hospital' },
    });
    const firstSlotId = state.dayState.placedCards[0]!.slotId;
    state = step(state, {
      type: 'place_card',
      actorSeat: 'mastermind',
      deckId: 'mastermind',
      cardId: 'mm_paranoia_plus_1_b',
      target: { kind: 'location', locationId: 'shrine' },
    });
    const secondSlotId = state.dayState.placedCards[1]!.slotId;

    // 撤回第 1 张，再放一张新牌到 city
    state = step(state, {
      type: 'unplace_card',
      actorSeat: 'mastermind',
      slotId: firstSlotId,
    });
    state = step(state, {
      type: 'place_card',
      actorSeat: 'mastermind',
      deckId: 'mastermind',
      cardId: 'mm_paranoia_minus_1',
      target: { kind: 'location', locationId: 'city' },
    });

    const slotIds = state.dayState.placedCards.map((s) => s.slotId);
    expect(new Set(slotIds).size).toBe(slotIds.length);
    expect(slotIds[0]).toBe(secondSlotId);
    expect(slotIds[1]).not.toBe(secondSlotId);

    // 撤回 secondSlotId 时只能删除 1 张，必须保留另一张
    const afterUnplace = step(state, {
      type: 'unplace_card',
      actorSeat: 'mastermind',
      slotId: secondSlotId,
    });
    expect(afterUnplace.dayState.placedCards).toHaveLength(1);
    expect(afterUnplace.dayState.placedCards[0]?.cardId).toBe('mm_paranoia_minus_1');
  });
});

describe('R-02：行动牌 4 阶优先级、虚张声势、禁止牌作用域与耗尽牌', () => {
  it('Forbid 牌仅抵消同类行动牌，不影响能力；虚张声势不产生效果但仍消耗 <once per loop>；mm_forbid_goodwill 不耗尽', () => {
    let state = createMatch({
      matchId: 'r02-priority',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_01_first_script',
    });

    // 预置 class_rep? 换剧本 #3 含 class_rep 且测试班长收回耗尽牌；本用例先测 4 阶优先级 + 耗尽 + 虚张声势
    // Day 1:
    // - 剧作家：mm_forbid_goodwill @ boy_student（不耗尽）、mm_intrigue_plus_2 @ hospital（1/L）、mm_move_diagonal @ doctor（1/L）
    // - 主角：deck0_goodwill_plus_2 @ boy_student（被 forbid_goodwill 抵消但仍耗尽！）、
    //         deck1_forbid_movement @ doctor（1/L，第 1 阶先于移动，阻断 doctor 斜向移动！）、
    //         deck2_paranoia_minus_1 @ shrine（1/L，虚张声势放地点无效果但仍耗尽！）
    state = playAllCardsForDay(
      state,
      [
        { cardId: 'mm_forbid_goodwill', target: { kind: 'character', characterId: 'boy_student' } },
        { cardId: 'mm_intrigue_plus_2', target: { kind: 'location', locationId: 'hospital' } },
        { cardId: 'mm_move_diagonal', target: { kind: 'character', characterId: 'doctor' } },
      ],
      {
        deck_0: {
          cardId: 'deck0_goodwill_plus_2',
          target: { kind: 'character', characterId: 'boy_student' },
        },
        deck_1: {
          cardId: 'deck1_forbid_movement',
          target: { kind: 'character', characterId: 'doctor' },
        },
        deck_2: {
          cardId: 'deck2_paranoia_minus_1',
          target: { kind: 'location', locationId: 'shrine' },
        },
      },
    );

    // 1. 阶 1 Forbid Movement 阻断了 doctor 的斜向移动，doctor 留在 hospital
    expect(charOf(state, 'doctor').location).toBe('hospital');
    // 2. 阶 3 Forbid Goodwill 阻断了 boy_student 的 Goodwill +2
    expect(charOf(state, 'boy_student').goodwill).toBe(0);
    // 3. 阶 4 hospital 获得 +2 阴谋，shrine 上虚张声势 Paranoia -1 无效果
    expect(state.dayState.locationIntrigue.hospital).toBe(2);
    expect(state.dayState.locationIntrigue.shrine).toBe(0);

    // 4. 耗尽牌校验：所有 <once per loop> 牌（含被禁止/虚张声势者）均进 exhaustedCardIds；mm_forbid_goodwill 绝不耗尽！
    expect(state.loopState.exhaustedCardIds).toEqual(
      expect.arrayContaining([
        'mm_intrigue_plus_2',
        'mm_move_diagonal',
        'deck0_goodwill_plus_2',
        'deck1_forbid_movement',
        'deck2_paranoia_minus_1',
      ]),
    );
    expect(state.loopState.exhaustedCardIds).not.toContain('mm_forbid_goodwill');
    expect(getAvailableCardsForDeck(state, 'mastermind')).toContain('mm_forbid_goodwill');
    expect(getAvailableCardsForDeck(state, 'mastermind')).not.toContain('mm_intrigue_plus_2');

    // 5. 禁止牌不影响角色好感能力与身份能力：
    // 同日即使 boy_student 身上吃过 Forbid Goodwill，但只要在好感阶段通过其他途径（如大小姐）仍可加好感；
    // 且 doctor（幕后黑手）在剧作家能力阶段仍可对医院 +1 阴谋（不受行动牌禁止影响）
    state = step(state, {
      type: 'use_mastermind_ability',
      actorSeat: 'mastermind',
      abilityKind: 'brain',
      sourceCharacterId: 'doctor',
      target: { kind: 'location', locationId: 'hospital' },
    });
    expect(state.dayState.locationIntrigue.hospital).toBe(3);
  });

  it('班长 2 心收回领袖已耗尽 <once per loop> 牌，轮回重置自动清空全部耗尽牌', () => {
    let state = createMatch({
      matchId: 'r02-class-rep-recover',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_03_young_womens_battlefield',
    });

    // 给班长 2 好感以便发动 2 心能力
    state = setupBoardViaGm(state, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'class_rep' },
        tokenType: 'goodwill',
        delta: 2,
      }),
    );

    // 领袖 protagonist_1（deck_0）打出 deck0_goodwill_plus_2（1/L）使其耗尽
    state = playAllCardsForDay(
      state,
      [
        { cardId: 'mm_intrigue_plus_2', target: { kind: 'location', locationId: 'hospital' } },
        { cardId: 'mm_paranoia_plus_1_a', target: { kind: 'location', locationId: 'shrine' } },
        { cardId: 'mm_paranoia_minus_1', target: { kind: 'location', locationId: 'city' } },
      ],
      {
        deck_0: {
          cardId: 'deck0_goodwill_plus_2',
          target: { kind: 'character', characterId: 'boy_student' },
        },
        deck_1: {
          cardId: 'deck1_goodwill_plus_2',
          target: { kind: 'character', characterId: 'girl_student' },
        },
        deck_2: {
          cardId: 'deck2_goodwill_plus_1',
          target: { kind: 'location', locationId: 'city' },
        },
      },
    );

    expect(state.loopState.exhaustedCardIds).toContain('deck0_goodwill_plus_2');
    expect(state.loopState.exhaustedCardIds).toContain('deck1_goodwill_plus_2');

    state = step(state, { type: 'end_mastermind_abilities', actorSeat: 'mastermind' });

    // 领袖 protagonist_1 不可收回他人（deck_1）的耗尽牌
    expect(() =>
      reduce(state, {
        type: 'request_goodwill_ability',
        actorSeat: 'protagonist_1',
        characterId: 'class_rep',
        abilityId: 'class_rep_recover_card',
        recoverCardId: 'deck1_goodwill_plus_2',
      }),
    ).toThrow(/当前领袖所控制牌组/);

    // 收回自己 deck_0 的 deck0_goodwill_plus_2 成功
    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'class_rep',
      abilityId: 'class_rep_recover_card',
      recoverCardId: 'deck0_goodwill_plus_2',
    });
    expect(state.loopState.exhaustedCardIds).not.toContain('deck0_goodwill_plus_2');
    expect(getAvailableCardsForDeck(state, 'deck_0')).toContain('deck0_goodwill_plus_2');
    // deck1_goodwill_plus_2 与 mm_intrigue_plus_2 仍在耗尽区
    expect(state.loopState.exhaustedCardIds).toContain('deck1_goodwill_plus_2');
    expect(state.loopState.exhaustedCardIds).toContain('mm_intrigue_plus_2');
  });
});

describe('R-03：同格不安 +1 与 -1 结算顺序', () => {
  it('初始不安为 0 时同格 Paranoia +1 与 Paranoia -1 最终必为 0（先 +1 后 -1），绝不为 1', () => {
    let state = createMatch({
      matchId: 'r03-paranoia-order',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_01_first_script',
    });

    expect(charOf(state, 'boy_student').paranoia).toBe(0);

    // 情况 1：剧作家打 +1、主角打 -1
    state = playAllCardsForDay(
      state,
      [
        { cardId: 'mm_paranoia_plus_1_a', target: { kind: 'character', characterId: 'boy_student' } },
        { cardId: 'mm_paranoia_minus_1', target: { kind: 'character', characterId: 'girl_student' } },
        { cardId: 'mm_forbid_paranoia', target: { kind: 'character', characterId: 'doctor' } },
      ],
      {
        deck_0: {
          cardId: 'deck0_paranoia_minus_1',
          target: { kind: 'character', characterId: 'boy_student' },
        },
        // 情况 2：反过来剧作家打 -1、主角打 +1，初始 0 同样必须先 +1 后 -1 得 0
        deck_1: {
          cardId: 'deck1_paranoia_plus_1',
          target: { kind: 'character', characterId: 'girl_student' },
        },
        // 情况 3：同格有 Forbid Paranoia 时，Paranoia +1 被完全取消
        deck_2: {
          cardId: 'deck2_paranoia_plus_1',
          target: { kind: 'character', characterId: 'doctor' },
        },
      },
    );

    expect(charOf(state, 'boy_student').paranoia).toBe(0);
    expect(charOf(state, 'girl_student').paranoia).toBe(0);
    expect(charOf(state, 'doctor').paranoia).toBe(0);
  });
});

describe('R-04：全场 >= 2 张 Forbid Intrigue 互消 + 邪教徒移动后忽略', () => {
  it('不同地点共打出 2 张 Forbid Intrigue 全场互相抵消，阴谋牌全部正常生效', () => {
    let state = createMatch({
      matchId: 'r04-mutual-cancel',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_02_prevailing_secrecy',
    });

    state = playAllCardsForDay(
      state,
      [
        { cardId: 'mm_intrigue_plus_2', target: { kind: 'location', locationId: 'hospital' } },
        { cardId: 'mm_intrigue_plus_1', target: { kind: 'character', characterId: 'doctor' } },
        { cardId: 'mm_paranoia_plus_1_a', target: { kind: 'location', locationId: 'city' } },
      ],
      {
        deck_0: {
          cardId: 'deck0_forbid_intrigue',
          target: { kind: 'location', locationId: 'hospital' },
        },
        deck_1: {
          cardId: 'deck1_forbid_intrigue',
          target: { kind: 'character', characterId: 'doctor' },
        },
        deck_2: {
          cardId: 'deck2_goodwill_plus_1',
          target: { kind: 'location', locationId: 'city' },
        },
      },
    );

    expect(state.dayState.phase).toBe('mastermind_abilities');
    expect(state.dayState.locationIntrigue.hospital).toBe(2);
    expect(charOf(state, 'doctor').intrigue).toBe(1);
  });

  it('仅 1 张 Forbid Intrigue 时：邪教徒在第 2 阶移动后到达该地点即可选择忽略（覆盖地点与同地角色）或不忽略', () => {
    // 剧本 #2：boy_student 是邪教徒，初始在 school；第 2 阶纵向移动后到达 shrine！
    const baseState = createMatch({
      matchId: 'r04-cultist-post-move',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_02_prevailing_secrecy',
    });

    expect(charOf(baseState, 'boy_student').location).toBe('school');

    // 1. 邪教徒移至 shrine 后，对 shrine 地点上的 Forbid Intrigue 触发询问
    const pausedLoc = playAllCardsForDay(
      baseState,
      [
        { cardId: 'mm_move_vertical', target: { kind: 'character', characterId: 'boy_student' } },
        { cardId: 'mm_intrigue_plus_2', target: { kind: 'location', locationId: 'shrine' } },
        { cardId: 'mm_paranoia_plus_1_a', target: { kind: 'location', locationId: 'city' } },
      ],
      {
        deck_0: {
          cardId: 'deck0_forbid_intrigue',
          target: { kind: 'location', locationId: 'shrine' },
        },
        deck_1: {
          cardId: 'deck1_goodwill_plus_1',
          target: { kind: 'location', locationId: 'city' },
        },
        deck_2: {
          cardId: 'deck2_goodwill_plus_1',
          target: { kind: 'location', locationId: 'hospital' },
        },
      },
    );

    // 移动已经在第 2 阶完成
    expect(charOf(pausedLoc, 'boy_student').location).toBe('shrine');
    expect(pausedLoc.dayState.phase).toBe('card_resolve');
    expect(pausedLoc.dayState.pendingDecision?.kind).toBe('cultist_ignore_forbid_intrigue');

    // 分支 A：剧作家选择 ignore: true -> 阴谋+2 穿透生效
    const ignoredState = step(pausedLoc, {
      type: 'resolve_cultist_forbid_intrigue',
      actorSeat: 'mastermind',
      ignore: true,
    });
    expect(ignoredState.dayState.locationIntrigue.shrine).toBe(2);
    expect(ignoredState.dayState.phase).toBe('mastermind_abilities');

    // 分支 B：剧作家选择 ignore: false（隐藏邪教徒身份）-> 阴谋+2 被阻断
    const hiddenState = step(pausedLoc, {
      type: 'resolve_cultist_forbid_intrigue',
      actorSeat: 'mastermind',
      ignore: false,
    });
    expect(hiddenState.dayState.locationIntrigue.shrine).toBe(0);
    expect(hiddenState.dayState.phase).toBe('mastermind_abilities');

    // 2. 邪教徒同时覆盖同地角色上的 Forbid Intrigue（shrine_maiden 在 shrine）
    const pausedChar = playAllCardsForDay(
      baseState,
      [
        { cardId: 'mm_move_vertical', target: { kind: 'character', characterId: 'boy_student' } },
        { cardId: 'mm_intrigue_plus_1', target: { kind: 'character', characterId: 'shrine_maiden' } },
        { cardId: 'mm_paranoia_plus_1_a', target: { kind: 'location', locationId: 'city' } },
      ],
      {
        deck_0: {
          cardId: 'deck0_forbid_intrigue',
          target: { kind: 'character', characterId: 'shrine_maiden' },
        },
        deck_1: {
          cardId: 'deck1_goodwill_plus_1',
          target: { kind: 'location', locationId: 'city' },
        },
        deck_2: {
          cardId: 'deck2_goodwill_plus_1',
          target: { kind: 'location', locationId: 'hospital' },
        },
      },
    );
    expect(pausedChar.dayState.pendingDecision?.kind).toBe('cultist_ignore_forbid_intrigue');
    const afterCharIgnore = step(pausedChar, {
      type: 'resolve_cultist_forbid_intrigue',
      actorSeat: 'mastermind',
      ignore: true,
    });
    expect(charOf(afterCharIgnore, 'shrine_maiden').intrigue).toBe(1);
  });
});

describe('R-05：2×2 移动合成代数、4 大禁入区与医生解禁', () => {
  it('内核与翻牌全覆盖 {H,H}、{V,V}、{D,D}、{H,V}、{D,H}、{D,V}、{H,V,D} 全部合成结果', () => {
    // 1. 纯代数校验（从 hospital=(0,0) 出发：H->shrine, V->city, D->school）
    expect(resolveCombinedMovement('hospital', ['move_horizontal', 'move_horizontal'], []).destination).toBe('shrine');
    expect(resolveCombinedMovement('hospital', ['move_vertical', 'move_vertical'], []).destination).toBe('city');
    expect(resolveCombinedMovement('hospital', ['move_diagonal', 'move_diagonal'], []).destination).toBe('school');
    expect(resolveCombinedMovement('hospital', ['move_horizontal', 'move_vertical'], []).destination).toBe('school');
    expect(resolveCombinedMovement('hospital', ['move_diagonal', 'move_horizontal'], []).destination).toBe('city');
    expect(resolveCombinedMovement('hospital', ['move_diagonal', 'move_vertical'], []).destination).toBe('shrine');
    expect(
      resolveCombinedMovement('hospital', ['move_horizontal', 'move_vertical', 'move_diagonal'], []),
    ).toEqual({ destination: 'hospital', blockedByForbidden: false, moved: false });

    // 2. 实战翻牌校验：{H,V}->D、{D,H}->V、{D,V}->H 与 {H,H}->H
    let state = createMatch({
      matchId: 'r05-algebra-play',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_01_first_script',
    });

    // boy_student(school): H+V -> hospital
    // girl_student(school): D+H -> V -> shrine
    // doctor(hospital): H+H -> shrine
    state = playAllCardsForDay(
      state,
      [
        { cardId: 'mm_move_horizontal', target: { kind: 'character', characterId: 'boy_student' } },
        { cardId: 'mm_move_diagonal', target: { kind: 'character', characterId: 'girl_student' } },
        { cardId: 'mm_move_vertical', target: { kind: 'character', characterId: 'police_officer' } },
      ],
      {
        deck_0: {
          cardId: 'deck0_move_vertical',
          target: { kind: 'character', characterId: 'boy_student' },
        },
        deck_1: {
          cardId: 'deck1_move_horizontal',
          target: { kind: 'character', characterId: 'girl_student' },
        },
        deck_2: {
          cardId: 'deck2_move_vertical',
          target: { kind: 'character', characterId: 'police_officer' },
        },
      },
    );

    expect(charOf(state, 'boy_student').location).toBe('hospital');
    expect(charOf(state, 'girl_student').location).toBe('shrine');
    // police_officer(city) V+V -> V -> hospital
    expect(charOf(state, 'police_officer').location).toBe('hospital');
  });

  it('实图禁入区全覆：异世界人禁医院、上班族禁学校、巫女禁都市、患者禁三地；医生 3 心解禁后患者可移出', () => {
    // 剧本 #5 包含 alien(禁 hospital)、office_worker(禁 school)、shrine_maiden(禁 city)、patient(禁 3 地)
    let state = createMatch({
      matchId: 'r05-forbidden',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_05_the_secret_that_was_kept',
    });

    // alien(shrine) H -> hospital（禁入）-> 留 shrine
    // office_worker(city) H -> school（禁入）-> 留 city
    // shrine_maiden(shrine) H+V=D -> city（禁入）-> 整次取消留 shrine
    state = playAllCardsForDay(
      state,
      [
        { cardId: 'mm_move_horizontal', target: { kind: 'character', characterId: 'alien' } },
        { cardId: 'mm_move_vertical', target: { kind: 'character', characterId: 'shrine_maiden' } },
        { cardId: 'mm_move_diagonal', target: { kind: 'character', characterId: 'patient' } },
      ],
      {
        deck_0: {
          cardId: 'deck0_move_horizontal',
          target: { kind: 'character', characterId: 'office_worker' },
        },
        deck_1: {
          cardId: 'deck1_move_horizontal',
          target: { kind: 'character', characterId: 'shrine_maiden' },
        },
        deck_2: {
          cardId: 'deck2_goodwill_plus_1',
          target: { kind: 'location', locationId: 'city' },
        },
      },
    );

    expect(charOf(state, 'alien').location).toBe('shrine');
    expect(charOf(state, 'office_worker').location).toBe('city');
    expect(charOf(state, 'shrine_maiden').location).toBe('shrine');
    expect(charOf(state, 'patient').location).toBe('hospital');

    // 验证医生 3 心解禁后，入院患者可在次日移出医院
    let docState = createMatch({
      matchId: 'r05-doctor-unlock-patient',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_02_prevailing_secrecy',
    });
    docState = setupBoardViaGm(docState, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'doctor' },
        tokenType: 'goodwill',
        delta: 3,
      }),
    );
    docState = advanceToGoodwillAbilities(docState);
    docState = step(docState, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'doctor',
      abilityId: 'doctor_release_patient',
    });
    expect(charOf(docState, 'patient').forbiddenLocationsRevoked).toBe(true);

    // 结束 Day 1（Day 1 有巫女不安扩散但不安 0 不触发）进入 Day 2，验证解禁跨日有效
    docState = step(docState, { type: 'end_goodwill_abilities', actorSeat: 'protagonist_1' });
    expect(docState.dayState.currentDay).toBe(2);
    expect(charOf(docState, 'patient').forbiddenLocationsRevoked).toBe(true);

    // Day 2 把患者从 hospital 纵向移至 city
    docState = playAllCardsForDay(
      docState,
      [
        { cardId: 'mm_move_vertical', target: { kind: 'character', characterId: 'patient' } },
        { cardId: 'mm_paranoia_plus_1_a', target: { kind: 'location', locationId: 'shrine' } },
        { cardId: 'mm_paranoia_minus_1', target: { kind: 'location', locationId: 'city' } },
      ],
      {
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
      },
    );
    expect(charOf(docState, 'patient').location).toBe('city' satisfies LocationId);
  });

  it('无视虚张声势、仅当角色有未阻断移动时生效：Forbid Movement 取消角色全部叠加移动牌', () => {
    let state = createMatch({
      matchId: 'r05-forbid-move',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_01_first_script',
    });
    state = playAllCardsForDay(
      state,
      [
        { cardId: 'mm_move_diagonal', target: { kind: 'character', characterId: 'boy_student' } },
        { cardId: 'mm_paranoia_plus_1_a', target: { kind: 'location', locationId: 'shrine' } },
        { cardId: 'mm_paranoia_minus_1', target: { kind: 'location', locationId: 'city' } },
      ],
      {
        deck_0: {
          cardId: 'deck0_forbid_movement',
          target: { kind: 'character', characterId: 'boy_student' },
        },
        deck_1: {
          cardId: 'deck1_goodwill_plus_1',
          target: { kind: 'location', locationId: 'shrine' },
        },
        deck_2: {
          cardId: 'deck2_goodwill_plus_1',
          target: { kind: 'location', locationId: 'city' },
        },
      },
    );

    expect(charOf(state, 'boy_student').location).toBe('school');
    const moveSnap = state.dayState.lastResolvedCards.find(
      (s) => s.cardId === 'mm_move_diagonal',
    );
    expect(moveSnap?.cancelled).toBe(true);
    expect(moveSnap?.exhausted).toBe(true);
  });
});

describe('辅助回归：playBluffCardsToMastermindAbilities 健壮性', () => {
  it('虚张声势驱动推进至剧作家能力阶段不改变任何盘面指示物', () => {
    const init = createMatch({
      matchId: 'helper-bluff',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_01_first_script',
    });
    const next = playBluffCardsToMastermindAbilities(init);
    expect(next.dayState.phase).toBe('mastermind_abilities');
    expect(next.dayState.locationIntrigue).toEqual({ hospital: 0, shrine: 0, city: 0, school: 0 });
    expect(next.loopState.exhaustedCardIds).toEqual([]);
  });
});
