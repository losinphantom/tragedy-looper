import { describe, expect, it } from 'vitest';
import { createMatch, getAvailableCardsForDeck, reduce } from '../index.js';
import {
  advanceToGoodwillAbilities,
  charOf,
  playAllCardsForDay,
  playBluffCardsToMastermindAbilities,
  runQuietDay,
  step,
} from './helpers.js';

describe('官方剧本端到端多轮回完整对局演练（E2E）', () => {
  it('官方剧本 #1《初来乍到》（First Steps）：完整 3 轮回演练（连环杀手速杀 + 自杀事件 + 末轮败北直判剧作家胜）+ 主角存活胜线', () => {
    // 路线 A：剧作家连赢 3 轮，First Steps 禁用 Final Guess 直接 mastermind_win
    let state = createMatch({
      matchId: 'e2e-script-01-mm-win',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_01_first_script',
    });

    expect(state.loopState.maxLoops).toBe(3);
    expect(state.loopState.daysPerLoop).toBe(4);

    // ---- Loop 1 Day 1：剧作家把 girl_student(key_person) 纵向移至 shrine 与 shrine_maiden(serial_killer) 独处速杀！ ----
    state = playAllCardsForDay(
      state,
      [
        { cardId: 'mm_move_vertical', target: { kind: 'character', characterId: 'girl_student' } },
        { cardId: 'mm_intrigue_plus_1', target: { kind: 'character', characterId: 'office_worker' } },
        { cardId: 'mm_paranoia_plus_1_a', target: { kind: 'character', characterId: 'doctor' } },
      ],
      {
        deck_0: {
          cardId: 'deck0_goodwill_plus_1',
          target: { kind: 'character', characterId: 'boy_student' },
        },
        deck_1: {
          cardId: 'deck1_goodwill_plus_1',
          target: { kind: 'character', characterId: 'police_officer' },
        },
        deck_2: {
          cardId: 'deck2_goodwill_plus_1',
          target: { kind: 'location', locationId: 'city' },
        },
      },
    );
    expect(charOf(state, 'girl_student').location).toBe('shrine');
    state = step(state, { type: 'end_mastermind_abilities', actorSeat: 'mastermind' });
    state = step(state, { type: 'end_goodwill_abilities', actorSeat: 'protagonist_1' });

    // 连环杀手夜间击杀关键人物女学生 -> 轮回 1 败北进入 Time Spiral
    expect(charOf(state, 'girl_student').alive).toBe(false);
    expect(state.loopState.status).toBe('time_spiral');
    expect(state.loopState.loopHistory).toHaveLength(1);
    expect(state.loopState.loopHistory[0]?.outcome).toBe('rule_loss');

    // ---- Loop 2：利用 3 天连续堆不安，Day 3 触发女学生自杀事件击杀关键人物！ ----
    state = step(state, { type: 'start_next_loop', actorSeat: 'protagonist_1' });
    expect(state.loopState.currentLoop).toBe(2);
    expect(charOf(state, 'girl_student').alive).toBe(true);
    expect(charOf(state, 'girl_student').location).toBe('school');

    for (let d = 1; d <= 3; d += 1) {
      state = playAllCardsForDay(
        state,
        [
          { cardId: 'mm_paranoia_plus_1_a', target: { kind: 'character', characterId: 'girl_student' } },
          { cardId: 'mm_paranoia_plus_1_b', target: { kind: 'location', locationId: 'hospital' } },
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
      state = step(state, { type: 'end_mastermind_abilities', actorSeat: 'mastermind' });
      state = step(state, {
        type: 'end_goodwill_abilities',
        actorSeat: state.dayState.leaderSeat,
      });
    }
    expect(state.dayState.incidentRecords[3]?.outcome).toBe('resolved');
    expect(charOf(state, 'girl_student').alive).toBe(false);
    expect(state.loopState.status).toBe('time_spiral');
    expect(state.loopState.loopHistory).toHaveLength(2);

    // ---- Loop 3：第 3 轮回再次以连环杀手速杀，因 First Steps 禁用 Final Guess，直接判 mastermind_win！ ----
    state = step(state, { type: 'start_next_loop', actorSeat: 'protagonist_1' });
    expect(state.loopState.currentLoop).toBe(3);
    state = playAllCardsForDay(
      state,
      [
        { cardId: 'mm_move_vertical', target: { kind: 'character', characterId: 'girl_student' } },
        { cardId: 'mm_paranoia_plus_1_a', target: { kind: 'location', locationId: 'hospital' } },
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
    state = step(state, { type: 'end_mastermind_abilities', actorSeat: 'mastermind' });
    state = step(state, { type: 'end_goodwill_abilities', actorSeat: state.dayState.leaderSeat });
    expect(state.loopState.status).toBe('mastermind_win');
    expect(state.loopState.loopHistory).toHaveLength(3);

    // 路线 B：主角稳守全部 4 天度过末日直接获胜
    let heroWin = createMatch({
      matchId: 'e2e-script-01-hero-win',
      mode: 'auto',
      playerCount: 2,
      scriptId: 'script_01_first_script',
    });
    for (let day = 1; day <= 4; day += 1) {
      heroWin = runQuietDay(heroWin);
    }
    expect(heroWin.loopState.status).toBe('protagonists_win');
  });

  it('官方剧本 #8《抗体携带者》（Basic Tragedy，10 人含手下）：多轮回含因果之线/蝴蝶效应/妄想病毒 + Final Guess 逐人指认逆转胜', () => {
    let state = createMatch({
      matchId: 'e2e-script-08',
      mode: 'auto',
      playerCount: 3,
      scriptId: 'script_08_those_with_antibodies',
    });

    // 1. 开局剧作家选「手下」起始地点为 school
    expect(state.dayState.pendingDecision?.kind).toBe('choose_henchman_location');
    state = step(state, {
      type: 'choose_henchman_location',
      actorSeat: 'mastermind',
      locationId: 'school',
    });
    expect(charOf(state, 'henchman').location).toBe('school');

    // 2. Loop 1 Day 1：剧作家给大小姐（误导者，上限 1）+1 不安，触发 Day 1 蝴蝶效应并给大小姐放 1 好感（铺垫下轮因果之线！）
    state = playAllCardsForDay(
      state,
      [
        { cardId: 'mm_paranoia_plus_1_a', target: { kind: 'character', characterId: 'rich_mans_daughter' } },
        { cardId: 'mm_paranoia_plus_1_b', target: { kind: 'character', characterId: 'henchman' } },
        { cardId: 'mm_forbid_goodwill', target: { kind: 'character', characterId: 'girl_student' } },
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
    state = step(state, { type: 'end_mastermind_abilities', actorSeat: 'mastermind' });
    state = step(state, { type: 'end_goodwill_abilities', actorSeat: state.dayState.leaderSeat });
    // Day 1 触发蝴蝶效应（犯人：大小姐），剧作家给大小姐放 1 好感
    expect(state.dayState.pendingDecision?.kind).toBe('resolve_incident_choice');
    state = step(state, {
      type: 'resolve_incident_choice',
      actorSeat: 'mastermind',
      targetCharacterId: 'rich_mans_daughter',
      tokenType: 'goodwill',
    });
    expect(charOf(state, 'rich_mans_daughter').goodwill).toBe(1);
    expect(state.dayState.incidentRecords[1]?.outcome).toBe('resolved');

    // 3 人局步骤 8 交接牌组 -> Day 2
    expect(state.dayState.pendingDecision?.kind).toBe('transfer_deck_to_next_leader');
    state = step(state, {
      type: 'transfer_deck_to_next_leader',
      actorSeat: 'protagonist_1',
      deckId: 'deck_0',
    });
    expect(state.dayState.currentDay).toBe(2);

    // 走完 Day 2（手下不安 1 触发邪气污染，神社 +2 阴谋）、Day 3、Day 4 末日（Change of Future 蝴蝶效应已发生必败）
    state = runQuietDay(state); // Day 2
    expect(state.dayState.incidentRecords[2]?.outcome).toBe('resolved');
    expect(state.dayState.locationIntrigue.shrine).toBe(2);
    state = runQuietDay(state); // Day 3
    state = runQuietDay(state, { skipDayEndOptional: true }); // Day 4 -> Change of Future 必触发 rule_loss
    expect(state.loopState.status).toBe('time_spiral');
    expect(state.loopState.loopHistory[0]?.outcome).toBe('rule_loss');

    // 3. Loop 2：验证因果之线给上轮有好感的大小姐自动发 2 不安！
    state = step(state, { type: 'start_next_loop', actorSeat: 'protagonist_1' });
    expect(state.dayState.pendingDecision?.kind).toBe('choose_henchman_location');
    state = step(state, {
      type: 'choose_henchman_location',
      actorSeat: 'mastermind',
      locationId: 'school',
    });
    expect(charOf(state, 'rich_mans_daughter').paranoia).toBe(2);

    // 结束 Loop 2 后通过 Time Spiral 主动进入 Final Guess，逐人指认全部 10 人（锁定 R-11：informer = person！）
    state = runQuietDay(state); // Day 1 自动触发大小姐蝴蝶效应！
    expect(state.dayState.pendingDecision?.kind).toBe('resolve_incident_choice');
    state = step(state, {
      type: 'resolve_incident_choice',
      actorSeat: 'mastermind',
      targetCharacterId: 'rich_mans_daughter',
      tokenType: 'intrigue',
    });
    if (state.dayState.pendingDecision?.kind === 'transfer_deck_to_next_leader') {
      state = step(state, {
        type: 'transfer_deck_to_next_leader',
        actorSeat: state.dayState.pendingDecision.actorSeat,
        deckId: state.dayState.pendingDecision.transferableDeckIds[0]!,
      });
    }
    state = runQuietDay(state); // Day 2
    state = runQuietDay(state); // Day 3
    state = runQuietDay(state, { skipDayEndOptional: true }); // Day 4 -> time_spiral
    expect(state.loopState.status).toBe('time_spiral');

    // 提前进入 Final Guess
    const fgStart = step(state, { type: 'enter_final_guess', actorSeat: 'protagonist_1' });
    expect(fgStart.loopState.status).toBe('final_guess');

    // 验证旧开源数据错误（把 informer 猜成 conspiracy_theorist）在 Final Guess 中立即判负！
    const badGuess = step(fgStart, {
      type: 'submit_final_guess_character',
      actorSeat: 'protagonist_1',
      characterId: 'informer',
      roleId: 'conspiracy_theorist',
    });
    expect(badGuess.loopState.status).toBe('mastermind_win');

    // 逐人指认全部 10 名角色（含 informer = person），全部命中后逆转获胜！
    const expectedRoles = [
      ['girl_student', 'person'],
      ['rich_mans_daughter', 'conspiracy_theorist'],
      ['class_rep', 'person'],
      ['shrine_maiden', 'cultist'],
      ['police_officer', 'person'],
      ['office_worker', 'person'],
      ['informer', 'person'],
      ['doctor', 'person'],
      ['patient', 'person'],
      ['henchman', 'time_traveler'],
    ] as const;

    let fg = fgStart;
    for (let i = 0; i < expectedRoles.length; i += 1) {
      const [cid, roleId] = expectedRoles[i]!;
      fg = step(fg, {
        type: 'submit_final_guess_character',
        actorSeat: 'protagonist_1',
        characterId: cid,
        roleId,
      });
      if (i < expectedRoles.length - 1) {
        expect(fg.loopState.status).toBe('final_guess');
      }
    }
    expect(fg.loopState.status).toBe('protagonists_win');
  });

  it('官方剧本 #10《无尽的快乐和悲伤故事》（Basic Tragedy，11 人）：禁用友好禁止、大人物领地学校、意外因素脑黑手、神格第 4 轮入场、Day 5 蝴蝶效应', () => {
    let state = createMatch({
      matchId: 'e2e-script-10',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_10_neverending_happy_and_sad_story',
    });

    // 1. 特殊规则：剧作家开局移除 mm_forbid_goodwill（仅 9 张可用牌，尝试打出必报错）
    const mmAvail = getAvailableCardsForDeck(state, 'mastermind');
    expect(mmAvail).toHaveLength(9);
    expect(mmAvail).not.toContain('mm_forbid_goodwill');
    expect(() =>
      reduce(state, {
        type: 'place_card',
        actorSeat: 'mastermind',
        deckId: 'mastermind',
        cardId: 'mm_forbid_goodwill',
        target: { kind: 'character', characterId: 'girl_student' },
      }),
    ).toThrow(/不可用/);

    // 2. 神格第 1–3 轮不在场
    expect(charOf(state, 'godly_being').onBoard).toBe(false);

    // 3. Loop 1 Day 1：剧作家发动大人物（误导者，领地 school）对学校内的大小姐（病娇恋人）+1 不安，再发动意外因素（剧外身份幕后黑手，school）对神社不行 -> 对大小姐 +1 阴谋，顺便用不安的传闻给神社 +1 阴谋
    state = playAllCardsForDay(
      state,
      [
        { cardId: 'mm_intrigue_plus_2', target: { kind: 'location', locationId: 'shrine' } },
        { cardId: 'mm_paranoia_plus_1_a', target: { kind: 'character', characterId: 'rich_mans_daughter' } },
        { cardId: 'mm_paranoia_plus_1_b', target: { kind: 'character', characterId: 'nurse' } },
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
    // 大人物（物理在 city，领地 school）作为误导者对领地 school 的大小姐 +1 不安
    state = step(state, {
      type: 'use_mastermind_ability',
      actorSeat: 'mastermind',
      abilityKind: 'conspiracy_theorist',
      sourceCharacterId: 'boss',
      target: { kind: 'character', characterId: 'rich_mans_daughter' },
    });
    // 意外因素（school）作为幕后黑手对大小姐 +1 阴谋
    state = step(state, {
      type: 'use_mastermind_ability',
      actorSeat: 'mastermind',
      abilityKind: 'brain',
      sourceCharacterId: 'mystery_boy',
      target: { kind: 'character', characterId: 'rich_mans_daughter' },
    });
    expect(charOf(state, 'rich_mans_daughter').paranoia).toBe(2);
    expect(charOf(state, 'rich_mans_daughter').intrigue).toBe(1);

    // 推进至 Day 5：验证剧本 #10 定案 Day 5 事件为蝴蝶效应（犯人：nurse）！
    state = step(state, { type: 'end_mastermind_abilities', actorSeat: 'mastermind' });
    state = step(state, { type: 'end_goodwill_abilities', actorSeat: 'protagonist_1' });
    // Day 2~4 给 nurse 凑满 3 不安（Day 1 已有 1，Day 2 & Day 3 各加 1）
    for (let d = 2; d <= 4; d += 1) {
      state = playAllCardsForDay(
        state,
        [
          {
            cardId: d <= 3 ? 'mm_paranoia_plus_1_a' : 'mm_paranoia_minus_1',
            target:
              d <= 3
                ? { kind: 'character', characterId: 'nurse' }
                : { kind: 'location', locationId: 'city' },
          },
          { cardId: 'mm_paranoia_plus_1_b', target: { kind: 'location', locationId: 'hospital' } },
          { cardId: 'mm_move_horizontal', target: { kind: 'location', locationId: 'school' } },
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
      state = step(state, { type: 'end_mastermind_abilities', actorSeat: 'mastermind' });
      state = step(state, {
        type: 'end_goodwill_abilities',
        actorSeat: state.dayState.leaderSeat,
      });
    }
    expect(state.dayState.currentDay).toBe(5);
    expect(charOf(state, 'nurse').paranoia).toBe(3);

    // Day 5 触发蝴蝶效应（犯人：nurse）
    state = runQuietDay(state);
    expect(state.dayState.pendingDecision?.kind).toBe('resolve_incident_choice');
    if (state.dayState.pendingDecision?.kind === 'resolve_incident_choice') {
      expect(state.dayState.pendingDecision.incidentId).toBe('butterfly_effect');
      expect(state.dayState.pendingDecision.culpritId).toBe('nurse');
    }
    state = step(state, {
      type: 'resolve_incident_choice',
      actorSeat: 'mastermind',
      targetCharacterId: 'nurse',
      tokenType: 'intrigue',
    });
    expect(state.dayState.incidentRecords[5]?.incidentId).toBe('butterfly_effect');
    expect(state.dayState.incidentRecords[5]?.outcome).toBe('resolved');

    // Day 6 末日：神社已有 2 阴谋 -> Giant Time Bomb 触发，进入 Time Spiral
    state = runQuietDay(state);
    expect(state.loopState.status).toBe('time_spiral');

    // 推进 Loop 2、Loop 3 均以神社 2 阴谋结束 -> Loop 4 神格（女巫）正式入场！
    for (let loop = 2; loop <= 3; loop += 1) {
      state = step(state, { type: 'start_next_loop', actorSeat: 'protagonist_1' });
      expect(state.loopState.currentLoop).toBe(loop);
      expect(charOf(state, 'godly_being').onBoard).toBe(false);
      // Day 1 对神社拍阴谋+2，其余 5 天空过
      state = playAllCardsForDay(
        state,
        [
          { cardId: 'mm_intrigue_plus_2', target: { kind: 'location', locationId: 'shrine' } },
          { cardId: 'mm_paranoia_plus_1_a', target: { kind: 'location', locationId: 'hospital' } },
          { cardId: 'mm_paranoia_plus_1_b', target: { kind: 'location', locationId: 'city' } },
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
      state = step(state, { type: 'end_mastermind_abilities', actorSeat: 'mastermind' });
      state = step(state, {
        type: 'end_goodwill_abilities',
        actorSeat: state.dayState.leaderSeat,
      });
      for (let d = 2; d <= 6; d += 1) {
        state = runQuietDay(state);
      }
      expect(state.loopState.status).toBe('time_spiral');
    }

    // 进入第 4 轮回：神格入场且 mm_forbid_goodwill 依然被禁用！
    state = step(state, { type: 'start_next_loop', actorSeat: 'protagonist_1' });
    expect(state.loopState.currentLoop).toBe(4);
    expect(charOf(state, 'godly_being').onBoard).toBe(true);
    expect(charOf(state, 'godly_being').location).toBe('shrine');
    expect(getAvailableCardsForDeck(state, 'mastermind')).not.toContain('mm_forbid_goodwill');
    // 意外因素第 4 轮回 3 心自爆应可公开剧外身份 brain
    state = playBluffCardsToMastermindAbilities(state);
    state = step(state, { type: 'end_mastermind_abilities', actorSeat: 'mastermind' });
    expect(state.dayState.phase).toBe('goodwill_abilities');
  });
});
