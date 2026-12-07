import { describe, expect, it } from 'vitest';
import { createMatch, getLegalActions, projectView, reduce } from '../index.js';
import {
  advanceToGoodwillAbilities,
  charOf,
  makeCustomMatch,
  runQuietDay,
  setupBoardViaGm,
  step,
} from './helpers.js';

describe('R-06：同阶段强制能力永远先于可选能力结算 + 双连环杀手选序 + 守护防死循环', () => {
  it('day_end 中连环杀手（强制）必先于杀手/病娇恋人/末日时间旅行者（可选）结算；守护挡死后不无限重触', () => {
    let state = makeCustomMatch({
      daysPerLoop: 1,
      secretScenario: {
        scriptId: 'r06-mandatory-first',
        tragedySetId: 'basic_tragedy',
        mainPlotId: 'murder_plan',
        subplotIds: ['the_hidden_freak', 'a_love_affair'],
        castCharacterIds: [
          'shrine_maiden',
          'boy_student',
          'girl_student',
          'office_worker',
          'doctor',
          'class_rep',
          'nurse',
        ],
        hiddenRolesByCharacter: {
          shrine_maiden: 'serial_killer',
          boy_student: 'person',
          girl_student: 'key_person',
          office_worker: 'killer',
          doctor: 'brain',
          class_rep: 'loved_one',
          nurse: 'friend',
        },
        entersOnLoopByCharacter: {},
        scheduledIncidents: [],
        incidentCulpritsByDay: {},
        removedMastermindCardIds: [],
        specialRules: [],
      },
    });

    // 构造同晚同时满足：
    // 1. 强制：shrine_maiden (连环杀手) 与 boy_student 独处 shrine（且 boy_student 带守护标记）
    // 2. 可选：office_worker (杀手) 有 4 阴谋；class_rep (病娇恋人) 有 3 不安 + 1 阴谋
    state = setupBoardViaGm(state, (s) => {
      s = step(s, {
        type: 'gm_override_move_character',
        actorSeat: 'mastermind',
        characterId: 'boy_student',
        locationId: 'shrine',
      });
      s = step(s, {
        type: 'gm_override_set_marker',
        actorSeat: 'mastermind',
        characterId: 'boy_student',
        extraGuardMarker: true,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'office_worker' },
        tokenType: 'intrigue',
        delta: 4,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'class_rep' },
        tokenType: 'paranoia',
        delta: 3,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'class_rep' },
        tokenType: 'intrigue',
        delta: 1,
      });
      return s;
    });

    state = runQuietDay(state, { skipDayEndOptional: false });

    // 验证强制连环杀手已先结算并打掉 boy_student 守护标记（且绝不无限重复触发），随后才停在可选能力决策！
    expect(charOf(state, 'boy_student').alive).toBe(true);
    expect(charOf(state, 'boy_student').extraGuardMarker).toBe(false);
    expect(state.dayState.phase).toBe('day_end');
    expect(state.dayState.pendingDecision?.kind).toBe('resolve_day_end_optional');
    if (state.dayState.pendingDecision?.kind === 'resolve_day_end_optional') {
      const kinds = state.dayState.pendingDecision.options.map((o) => o.kind);
      expect(kinds).toEqual(
        expect.arrayContaining(['killer_kill_protagonists', 'loved_one_kill_protagonists']),
      );
    }

    // 进一步验证：若杀手打带守护标记的 key_person 失败后，同晚不可再重复发动杀 key_person，仍可选择杀主角或 skip
    let killerGuard = makeCustomMatch({
      daysPerLoop: 2,
      secretScenario: {
        scriptId: 'r06-killer-guard',
        tragedySetId: 'first_steps',
        mainPlotId: 'murder_plan',
        subplotIds: ['shadow_of_the_ripper'],
        castCharacterIds: ['girl_student', 'office_worker', 'doctor'],
        hiddenRolesByCharacter: {
          girl_student: 'key_person',
          office_worker: 'killer',
          doctor: 'brain',
        },
        entersOnLoopByCharacter: {},
        scheduledIncidents: [],
        incidentCulpritsByDay: {},
        removedMastermindCardIds: [],
        specialRules: [],
      },
    });
    killerGuard = setupBoardViaGm(killerGuard, (s) => {
      s = step(s, {
        type: 'gm_override_move_character',
        actorSeat: 'mastermind',
        characterId: 'girl_student',
        locationId: 'city',
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'girl_student' },
        tokenType: 'intrigue',
        delta: 2,
      });
      s = step(s, {
        type: 'gm_override_set_marker',
        actorSeat: 'mastermind',
        characterId: 'girl_student',
        extraGuardMarker: true,
      });
      return s;
    });
    killerGuard = runQuietDay(killerGuard, { skipDayEndOptional: false });
    expect(killerGuard.dayState.pendingDecision?.kind).toBe('resolve_day_end_optional');
    killerGuard = step(killerGuard, {
      type: 'resolve_day_end_ability',
      actorSeat: 'mastermind',
      choice: { kind: 'killer_kill_key_person', sourceCharacterId: 'office_worker' },
    });
    // 守护标记挡死，自动推进至第 2 天，绝不死循环重复弹窗！
    expect(charOf(killerGuard, 'girl_student').alive).toBe(true);
    expect(charOf(killerGuard, 'girl_student').extraGuardMarker).toBe(false);
    expect(killerGuard.dayState.currentDay).toBe(2);
  });

  it('双连环杀手同地互斥（经 Paranoia Virus 产生）时，剧作家选择先后顺序后死者不再反杀', () => {
    let state = makeCustomMatch({
      daysPerLoop: 2,
      secretScenario: {
        scriptId: 'r06-dual-sk',
        tragedySetId: 'basic_tragedy',
        mainPlotId: 'the_sealed_item',
        subplotIds: ['paranoia_virus', 'threads_of_fate'],
        castCharacterIds: ['boy_student', 'girl_student', 'doctor', 'informer'],
        hiddenRolesByCharacter: {
          boy_student: 'person',
          girl_student: 'person',
          doctor: 'brain',
          informer: 'conspiracy_theorist',
        },
        entersOnLoopByCharacter: {},
        scheduledIncidents: [],
        incidentCulpritsByDay: {},
        removedMastermindCardIds: [],
        specialRules: [],
      },
    });

    // boy_student 与 girl_student 均在 school 且均 >= 3 不安 -> 两人都是连环杀手且互为唯一目标！
    state = setupBoardViaGm(state, (s) => {
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'boy_student' },
        tokenType: 'paranoia',
        delta: 3,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'girl_student' },
        tokenType: 'paranoia',
        delta: 3,
      });
      return s;
    });

    state = runQuietDay(state);
    expect(state.dayState.pendingDecision?.kind).toBe('choose_serial_killer_order');

    // 剧作家选 boy_student 先动手 -> girl_student 死亡 -> boy_student 存活并进入 Day 2！
    state = step(state, {
      type: 'choose_serial_killer_order',
      actorSeat: 'mastermind',
      characterId: 'boy_student',
    });
    expect(charOf(state, 'girl_student').alive).toBe(false);
    expect(charOf(state, 'boy_student').alive).toBe(true);
    expect(state.dayState.currentDay).toBe(2);
  });
});

describe('R-08：尸体（Corpse）语义、Threads of Fate 保留好感与异世界人复活挚友', () => {
  it('尸体不计活体人数（连环杀手面对 1 活人 + 2 尸体仍必杀），失去标签与能力，但保留 Goodwill 供 Threads of Fate', () => {
    let state = makeCustomMatch({
      maxLoops: 2,
      daysPerLoop: 2,
      secretScenario: {
        scriptId: 'r08-corpse',
        tragedySetId: 'basic_tragedy',
        mainPlotId: 'the_sealed_item',
        subplotIds: ['the_hidden_freak', 'threads_of_fate'],
        castCharacterIds: [
          'shrine_maiden',
          'boy_student',
          'girl_student',
          'rich_mans_daughter',
          'doctor',
          'alien',
        ],
        hiddenRolesByCharacter: {
          shrine_maiden: 'serial_killer',
          boy_student: 'person',
          girl_student: 'person',
          rich_mans_daughter: 'person',
          doctor: 'brain',
          alien: 'friend',
        },
        entersOnLoopByCharacter: {},
        scheduledIncidents: [],
        incidentCulpritsByDay: {},
        removedMastermindCardIds: [],
        specialRules: [],
      },
    });

    // 把 boy_student / girl_student / rich_mans_daughter 移到 shrine：
    // 先让 girl_student（带 2 好感）与 rich_mans_daughter 成为尸体，只留 boy_student（活体）与连环杀手 shrine_maiden 同地！
    // 同时把 alien 移离 shrine 到 city 以免算作活体
    state = setupBoardViaGm(state, (s) => {
      s = step(s, {
        type: 'gm_override_move_character',
        actorSeat: 'mastermind',
        characterId: 'alien',
        locationId: 'city',
      });
      for (const cid of ['boy_student', 'girl_student', 'rich_mans_daughter'] as const) {
        s = step(s, {
          type: 'gm_override_move_character',
          actorSeat: 'mastermind',
          characterId: cid,
          locationId: 'shrine',
        });
      }
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'girl_student' },
        tokenType: 'goodwill',
        delta: 2,
      });
      s = step(s, {
        type: 'gm_override_set_character_alive',
        actorSeat: 'mastermind',
        characterId: 'girl_student',
        alive: false,
      });
      s = step(s, {
        type: 'gm_override_set_character_alive',
        actorSeat: 'mastermind',
        characterId: 'rich_mans_daughter',
        alive: false,
      });
      // 给 boy_student 2 好感，验证其无法以已死学生尸体为目标
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'boy_student' },
        tokenType: 'goodwill',
        delta: 2,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'location', locationId: 'shrine' },
        tokenType: 'intrigue',
        delta: 2,
      });
      return s;
    });

    // 尸体无法作为行动牌目标
    expect(() =>
      reduce(state, {
        type: 'place_card',
        actorSeat: 'mastermind',
        deckId: 'mastermind',
        cardId: 'mm_paranoia_plus_1_a',
        target: { kind: 'character', characterId: 'girl_student' },
      }),
    ).toThrow(/尸体不能放置行动牌/);

    // 尸体无法作为好感能力目标，且无法自己发动好感能力
    state = advanceToGoodwillAbilities(state);
    expect(() =>
      reduce(state, {
        type: 'request_goodwill_ability',
        actorSeat: 'protagonist_1',
        characterId: 'girl_student',
        abilityId: 'girl_student_calm_student',
        targetCharacterId: 'boy_student',
      }),
    ).toThrow(/已死亡/);
    expect(() =>
      reduce(state, {
        type: 'request_goodwill_ability',
        actorSeat: 'protagonist_1',
        characterId: 'boy_student',
        abilityId: 'boy_student_calm_student',
        targetCharacterId: 'girl_student',
      }),
    ).toThrow(/已死亡/);

    // 结束 Day 1：连环杀手与「1 活人（boy_student）+ 2 具尸体」同地 -> 必杀 boy_student！
    state = step(state, { type: 'end_goodwill_abilities', actorSeat: 'protagonist_1' });
    expect(charOf(state, 'boy_student').alive).toBe(false);
    // 尸体保留 Goodwill！
    expect(charOf(state, 'girl_student').goodwill).toBe(2);
    expect(charOf(state, 'boy_student').goodwill).toBe(2);

    // 走完 Day 2 因神社 2 阴谋失败进入第 2 轮回 -> Threads of Fate 必须给上轮死前带好感的尸体（girl_student & boy_student）发 2 不安！
    state = runQuietDay(state);
    expect(state.loopState.status).toBe('time_spiral');
    expect(state.loopState.previousLoopGoodwillCharacterIds).toEqual(
      expect.arrayContaining(['girl_student', 'boy_student']),
    );
    state = step(state, { type: 'start_next_loop', actorSeat: 'protagonist_1' });
    expect(charOf(state, 'girl_student').paranoia).toBe(2);
    expect(charOf(state, 'boy_student').paranoia).toBe(2);
    expect(charOf(state, 'girl_student').alive).toBe(true);
  });

  it('Friend 死在 Day 1 不立即暴露也不立即败北；若在末日前被异世界人复活则 loop_end 不暴露且主角胜；若未复活则暴露且次轮开局 +1 好感', () => {
    const base = makeCustomMatch({
      maxLoops: 2,
      daysPerLoop: 2,
      secretScenario: {
        scriptId: 'r08-friend-revive',
        tragedySetId: 'basic_tragedy',
        mainPlotId: 'the_sealed_item',
        subplotIds: ['the_hidden_freak', 'threads_of_fate'],
        castCharacterIds: ['alien', 'shrine_maiden', 'boy_student', 'doctor'],
        hiddenRolesByCharacter: {
          alien: 'person',
          shrine_maiden: 'friend',
          boy_student: 'serial_killer',
          doctor: 'brain',
        },
        entersOnLoopByCharacter: {},
        scheduledIncidents: [{ day: 1, incidentId: 'suicide', culpritId: 'shrine_maiden' }],
        incidentCulpritsByDay: { 1: 'shrine_maiden' },
        removedMastermindCardIds: [],
        specialRules: [],
      },
    });

    // Day 1：让挚友 shrine_maiden 自杀死亡（给 alien 5 好感备用）
    const setup = setupBoardViaGm(base, (s) => {
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'shrine_maiden' },
        tokenType: 'paranoia',
        delta: 2,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'alien' },
        tokenType: 'goodwill',
        delta: 5,
      });
      return s;
    });
    const afterDay1 = runQuietDay(setup);
    // 挚友死在 Day 1：不立即结束轮回、不立即暴露身份！
    expect(charOf(afterDay1, 'shrine_maiden').alive).toBe(false);
    expect(afterDay1.loopState.status).toBe('playing');
    expect(afterDay1.dayState.currentDay).toBe(2);
    expect(afterDay1.loopState.revealedRoles.shrine_maiden).toBeUndefined();

    // 分支 A：Day 2 异世界人 5 心复活挚友 -> 末日存活，不暴露且主角直接获胜！
    let branchA = advanceToGoodwillAbilities(afterDay1);
    branchA = step(branchA, {
      type: 'request_goodwill_ability',
      actorSeat: branchA.dayState.leaderSeat,
      characterId: 'alien',
      abilityId: 'alien_revive_corpse',
      targetCharacterId: 'shrine_maiden',
    });
    expect(charOf(branchA, 'shrine_maiden').alive).toBe(true);
    branchA = step(branchA, {
      type: 'end_goodwill_abilities',
      actorSeat: branchA.dayState.leaderSeat,
    });
    expect(branchA.loopState.status).toBe('protagonists_win');
    expect(branchA.loopState.revealedRoles.shrine_maiden).toBeUndefined();

    // 分支 B：Day 2 不复活 -> 末日 loop_end 暴露挚友身份并判 rule_loss；第 2 轮回开局挚友自动 +1 好感！
    let branchB = runQuietDay(afterDay1);
    expect(branchB.loopState.status).toBe('time_spiral');
    expect(branchB.loopState.loopHistory[0]?.outcome).toBe('rule_loss');
    expect(branchB.loopState.revealedRoles.shrine_maiden).toBe('friend');
    branchB = step(branchB, { type: 'start_next_loop', actorSeat: 'protagonist_1' });
    expect(charOf(branchB, 'shrine_maiden').goodwill).toBe(1);
  });
});

describe('R-09：延迟进场、Time Spiral 与 First Steps 变体', () => {
  it('神格 entersOnLoop: 3 第 1–2 轮不可选作任何目标，第 3 轮自动入场；Basic Tragedy 可经 Time Spiral 跳入 Final Guess', () => {
    let state = createMatch({
      matchId: 'r09-delayed-entry',
      mode: 'auto',
      playerCount: 4,
      daysPerLoop: 1,
      scriptId: 'script_06_the_future_of_the_gods',
    });

    // Loop 1：神格未入场，严禁放牌
    expect(charOf(state, 'godly_being').onBoard).toBe(false);
    expect(() =>
      reduce(state, {
        type: 'place_card',
        actorSeat: 'mastermind',
        deckId: 'mastermind',
        cardId: 'mm_paranoia_plus_1_a',
        target: { kind: 'character', characterId: 'godly_being' },
      }),
    ).toThrow(/尚未入场/);

    // Loop 1 末日通过 boy_student（时间旅行者好感 0 <= 2）判负进入 Time Spiral
    state = runQuietDay(state, { skipDayEndOptional: false });
    state = step(state, {
      type: 'resolve_day_end_ability',
      actorSeat: 'mastermind',
      choice: { kind: 'time_traveler_low_goodwill_loss', sourceCharacterId: 'boy_student' },
    });
    expect(state.loopState.status).toBe('time_spiral');
    expect(getLegalActions(state, 'protagonist_1')).toEqual(
      expect.arrayContaining(['start_next_loop', 'enter_final_guess']),
    );

    // 验证可跳过剩余轮回直入 Final Guess
    const earlyFg = step(state, { type: 'enter_final_guess', actorSeat: 'protagonist_1' });
    expect(earlyFg.loopState.status).toBe('final_guess');

    // 进入 Loop 2：神格仍未入场
    state = step(state, { type: 'start_next_loop', actorSeat: 'protagonist_1' });
    expect(state.loopState.currentLoop).toBe(2);
    expect(charOf(state, 'godly_being').onBoard).toBe(false);

    state = runQuietDay(state, { skipDayEndOptional: false });
    state = step(state, {
      type: 'resolve_day_end_ability',
      actorSeat: 'mastermind',
      choice: { kind: 'time_traveler_low_goodwill_loss', sourceCharacterId: 'boy_student' },
    });

    // 进入 Loop 3：神格正式入场于神社且可作为行动牌目标！
    state = step(state, { type: 'start_next_loop', actorSeat: 'protagonist_1' });
    expect(state.loopState.currentLoop).toBe(3);
    expect(charOf(state, 'godly_being').onBoard).toBe(true);
    expect(charOf(state, 'godly_being').location).toBe('shrine');
    const placed = step(state, {
      type: 'place_card',
      actorSeat: 'mastermind',
      deckId: 'mastermind',
      cardId: 'mm_paranoia_plus_1_a',
      target: { kind: 'character', characterId: 'godly_being' },
    });
    expect(placed.dayState.placedCards).toHaveLength(1);
  });

  it('First Steps 禁用 Final Guess：Time Spiral 不可跳入，全轮回败北直接 mastermind_win', () => {
    let state = createMatch({
      matchId: 'r09-first-steps-no-fg',
      mode: 'auto',
      playerCount: 4,
      maxLoops: 2,
      daysPerLoop: 1,
      scriptId: 'script_02_prevailing_secrecy',
    });

    // Loop 1：学校 2 阴谋失败
    state = setupBoardViaGm(state, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'location', locationId: 'school' },
        tokenType: 'intrigue',
        delta: 2,
      }),
    );
    state = runQuietDay(state);
    expect(state.loopState.status).toBe('time_spiral');
    expect(getLegalActions(state, 'protagonist_1')).not.toContain('enter_final_guess');
    expect(() =>
      reduce(state, { type: 'enter_final_guess', actorSeat: 'protagonist_1' }),
    ).toThrow(/禁用最终推理/);

    // Loop 2 再次失败 -> 直接 mastermind_win，绝不进 final_guess！
    state = step(state, { type: 'start_next_loop', actorSeat: 'protagonist_1' });
    state = setupBoardViaGm(state, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'location', locationId: 'school' },
        tokenType: 'intrigue',
        delta: 2,
      }),
    );
    state = runQuietDay(state);
    expect(state.loopState.status).toBe('mastermind_win');
  });
});

describe('R-10 三档播报与全部 9 种官方事件核心边界', () => {
  it('医院事件三态：0 阴谋 occurred_no_effect（刑警 4 心可查凶）、1 阴谋全死（含关键人物+挚友同死不漏暴露！）、>=2 阴谋先全死再主角死', () => {
    // 场景 1：0 阴谋 -> occurred_no_effect，且刑警 4 心可查出凶手
    let s0 = makeCustomMatch({
      daysPerLoop: 2,
      secretScenario: {
        scriptId: 'inc-hosp-0',
        tragedySetId: 'basic_tragedy',
        mainPlotId: 'the_sealed_item',
        subplotIds: ['a_love_affair', 'threads_of_fate'],
        castCharacterIds: ['boy_student', 'police_officer', 'doctor', 'patient'],
        hiddenRolesByCharacter: {
          boy_student: 'brain',
          police_officer: 'person',
          doctor: 'lover',
          patient: 'loved_one',
        },
        entersOnLoopByCharacter: {},
        scheduledIncidents: [{ day: 1, incidentId: 'hospital_incident', culpritId: 'boy_student' }],
        incidentCulpritsByDay: { 1: 'boy_student' },
        removedMastermindCardIds: [],
        specialRules: [],
      },
    });
    s0 = setupBoardViaGm(s0, (s) => {
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'boy_student' },
        tokenType: 'paranoia',
        delta: 2,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'police_officer' },
        tokenType: 'goodwill',
        delta: 4,
      });
      return s;
    });
    s0 = runQuietDay(s0);
    expect(s0.dayState.incidentRecords[1]?.outcome).toBe('occurred_no_effect');
    expect(charOf(s0, 'doctor').alive).toBe(true);
    expect(charOf(s0, 'patient').alive).toBe(true);
    // Day 2 刑警 4 心必须能查出 Day 1 医院事件凶手 boy_student！
    s0 = advanceToGoodwillAbilities(s0);
    s0 = step(s0, {
      type: 'request_goodwill_ability',
      actorSeat: s0.dayState.leaderSeat,
      characterId: 'police_officer',
      abilityId: 'police_officer_investigate_culprit',
      incidentDay: 1,
    });
    expect(s0.loopState.revealedIncidentCulprits[1]).toBe('boy_student');

    // 场景 2：1 阴谋 -> 医院内所有活人同时死亡！
    // 关键边界：当 doctor(key_person) 排在 patient(friend) 之前同在医院时，二者必须同时死亡且 patient(friend) 必须暴露！
    let s1 = makeCustomMatch({
      daysPerLoop: 2,
      secretScenario: {
        scriptId: 'inc-hosp-1-simultaneous',
        tragedySetId: 'basic_tragedy',
        mainPlotId: 'murder_plan',
        subplotIds: ['the_hidden_freak', 'threads_of_fate'],
        castCharacterIds: ['boy_student', 'doctor', 'patient', 'office_worker', 'nurse'],
        hiddenRolesByCharacter: {
          boy_student: 'serial_killer',
          doctor: 'key_person',
          patient: 'friend',
          office_worker: 'killer',
          nurse: 'brain',
        },
        entersOnLoopByCharacter: {},
        scheduledIncidents: [{ day: 1, incidentId: 'hospital_incident', culpritId: 'boy_student' }],
        incidentCulpritsByDay: { 1: 'boy_student' },
        removedMastermindCardIds: [],
        specialRules: [],
      },
    });
    s1 = setupBoardViaGm(s1, (s) => {
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'location', locationId: 'hospital' },
        tokenType: 'intrigue',
        delta: 1,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'boy_student' },
        tokenType: 'paranoia',
        delta: 2,
      });
      return s;
    });
    s1 = runQuietDay(s1);
    expect(s1.dayState.incidentRecords[1]?.outcome).toBe('resolved');
    expect(charOf(s1, 'doctor').alive).toBe(false);
    // 必须同时杀死排在 key_person 后面的 patient 与 nurse，且 patient(friend) 在 loop_end 暴露！
    expect(charOf(s1, 'patient').alive).toBe(false);
    expect(charOf(s1, 'nurse').alive).toBe(false);
    expect(s1.loopState.revealedRoles.patient).toBe('friend');
    expect(s1.loopState.loopHistory[0]?.outcome).toBe('rule_loss');

    // 场景 3：2 阴谋 -> 先全死医院内活人（含 Friend 暴露），并且主角死亡（protagonists_killed）
    let s2 = setupBoardViaGm(
      makeCustomMatch({
        daysPerLoop: 2,
        secretScenario: {
          scriptId: 'inc-hosp-2',
          tragedySetId: 'basic_tragedy',
          mainPlotId: 'the_sealed_item',
          subplotIds: ['the_hidden_freak', 'threads_of_fate'],
          castCharacterIds: ['boy_student', 'patient', 'doctor'],
          hiddenRolesByCharacter: {
            boy_student: 'serial_killer',
            patient: 'friend',
            doctor: 'brain',
          },
          entersOnLoopByCharacter: {},
          scheduledIncidents: [{ day: 1, incidentId: 'hospital_incident', culpritId: 'boy_student' }],
          incidentCulpritsByDay: { 1: 'boy_student' },
          removedMastermindCardIds: [],
          specialRules: [],
        },
      }),
      (s) => {
        s = step(s, {
          type: 'gm_override_adjust_token',
          actorSeat: 'mastermind',
          target: { kind: 'location', locationId: 'hospital' },
          tokenType: 'intrigue',
          delta: 2,
        });
        s = step(s, {
          type: 'gm_override_adjust_token',
          actorSeat: 'mastermind',
          target: { kind: 'character', characterId: 'boy_student' },
          tokenType: 'paranoia',
          delta: 2,
        });
        return s;
      },
    );
    s2 = runQuietDay(s2);
    expect(charOf(s2, 'patient').alive).toBe(false);
    expect(charOf(s2, 'doctor').alive).toBe(false);
    expect(s2.loopState.revealedRoles.patient).toBe('friend');
    expect(s2.loopState.loopHistory[0]?.outcome).toBe('protagonists_killed');
  });

  it('Spreading 等量转移（1 好感仅转 1 好感不凭空加 2；全员 0 好感 occurred_no_effect）', () => {
    const base = makeCustomMatch({
      daysPerLoop: 2,
      secretScenario: {
        scriptId: 'inc-spreading',
        tragedySetId: 'basic_tragedy',
        mainPlotId: 'the_sealed_item',
        subplotIds: ['a_love_affair', 'threads_of_fate'],
        castCharacterIds: ['shrine_maiden', 'boy_student', 'girl_student'],
        hiddenRolesByCharacter: {
          shrine_maiden: 'brain',
          boy_student: 'lover',
          girl_student: 'loved_one',
        },
        entersOnLoopByCharacter: {},
        scheduledIncidents: [{ day: 1, incidentId: 'spreading', culpritId: 'shrine_maiden' }],
        incidentCulpritsByDay: { 1: 'shrine_maiden' },
        removedMastermindCardIds: [],
        specialRules: [],
      },
    });

    // 全员 0 好感 -> occurred_no_effect
    let zeroRes = setupBoardViaGm(base, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'shrine_maiden' },
        tokenType: 'paranoia',
        delta: 2,
      }),
    );
    zeroRes = runQuietDay(zeroRes);
    expect(zeroRes.dayState.incidentRecords[1]?.outcome).toBe('occurred_no_effect');

    // boy_student 仅有 1 好感 -> 只能等量转移 1 好感给 girl_student（绝不能给 girl_student 加 2！）
    let oneRes = setupBoardViaGm(base, (s) => {
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'shrine_maiden' },
        tokenType: 'paranoia',
        delta: 2,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'boy_student' },
        tokenType: 'goodwill',
        delta: 1,
      });
      return s;
    });
    oneRes = runQuietDay(oneRes);
    expect(oneRes.dayState.pendingDecision?.kind).toBe('resolve_incident_choice');
    oneRes = step(oneRes, {
      type: 'resolve_incident_choice',
      actorSeat: 'mastermind',
      targetCharacterId: 'boy_student',
      secondaryCharacterId: 'girl_student',
    });
    expect(charOf(oneRes, 'boy_student').goodwill).toBe(0);
    expect(charOf(oneRes, 'girl_student').goodwill).toBe(1);
  });

  it('Missing Person 受禁入区限制，且犯人留在原地时公开日志绝不可泄露犯人姓名或 characterId！', () => {
    // 1. 患者未解禁（仅 hospital 合法）且与 doctor、nurse 同在医院发狂：自动留在医院放 1 阴谋时，公开日志不得暴露「入院患者」！
    let pState = makeCustomMatch({
      daysPerLoop: 2,
      secretScenario: {
        scriptId: 'inc-mp-patient',
        tragedySetId: 'basic_tragedy',
        mainPlotId: 'the_sealed_item',
        subplotIds: ['a_love_affair', 'threads_of_fate'],
        castCharacterIds: ['patient', 'doctor', 'office_worker'],
        hiddenRolesByCharacter: {
          patient: 'person',
          doctor: 'brain',
          office_worker: 'lover',
        },
        entersOnLoopByCharacter: {},
        scheduledIncidents: [
          { day: 1, incidentId: 'missing_person', culpritId: 'patient' },
          { day: 2, incidentId: 'missing_person', culpritId: 'office_worker' },
        ],
        incidentCulpritsByDay: { 1: 'patient', 2: 'office_worker' },
        removedMastermindCardIds: [],
        specialRules: [],
      },
    });
    pState = setupBoardViaGm(pState, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'patient' },
        tokenType: 'paranoia',
        delta: 2,
      }),
    );
    pState = runQuietDay(pState);
    expect(pState.dayState.incidentRecords[1]?.outcome).toBe('resolved');
    expect(charOf(pState, 'patient').location).toBe('hospital');
    expect(pState.dayState.locationIntrigue.hospital).toBe(1);

    // 红队防剧透断言：患者未发生跨区位移，公开日志中绝不可出现「入院患者」或 payload.characterId = 'patient'！
    const heroViewDay1 = projectView(pState, 'protagonist_1');
    const mpLogsDay1 = heroViewDay1.auditLog.filter((e) => e.kind === 'incident');
    expect(JSON.stringify(mpLogsDay1)).not.toContain('入院患者');
    expect(JSON.stringify(mpLogsDay1)).not.toContain('"patient"');

    // 2. Day 2 上班族（禁入学校）触发 Missing Person：严禁选 school，若选原地 city 亦不得泄露「上班族」
    pState = setupBoardViaGm(pState, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'office_worker' },
        tokenType: 'paranoia',
        delta: 2,
      }),
    );
    pState = runQuietDay(pState);
    expect(pState.dayState.pendingDecision?.kind).toBe('resolve_incident_choice');
    expect(() =>
      reduce(pState, {
        type: 'resolve_incident_choice',
        actorSeat: 'mastermind',
        targetLocationId: 'school',
      }),
    ).toThrow(/不合法/);

    // 选原地 city 隐藏犯人
    const stayed = step(pState, {
      type: 'resolve_incident_choice',
      actorSeat: 'mastermind',
      targetLocationId: 'city',
    });
    expect(stayed.dayState.locationIntrigue.city).toBe(1);
    const mpLogsDay2 = projectView(stayed, 'protagonist_1').auditLog.filter(
      (e) => e.kind === 'incident' && e.day === 2,
    );
    expect(JSON.stringify(mpLogsDay2)).not.toContain('上班族');
    expect(JSON.stringify(mpLogsDay2)).not.toContain('"office_worker"');
  });

  it('其余 6 事件边界：Murder、Faraway Murder（可杀自身/无目标无效果）、Increasing Unease（须两不同人）、Foul Evil、Suicide、Butterfly Effect（含自身触发 Change of Future）', () => {
    let state = makeCustomMatch({
      daysPerLoop: 5,
      secretScenario: {
        scriptId: 'inc-remaining-six',
        tragedySetId: 'basic_tragedy',
        mainPlotId: 'change_of_future',
        subplotIds: ['a_love_affair', 'threads_of_fate'],
        castCharacterIds: ['boy_student', 'girl_student', 'rich_mans_daughter', 'doctor', 'shrine_maiden'],
        hiddenRolesByCharacter: {
          boy_student: 'time_traveler',
          girl_student: 'cultist',
          rich_mans_daughter: 'lover',
          doctor: 'loved_one',
          shrine_maiden: 'person',
        },
        entersOnLoopByCharacter: {},
        scheduledIncidents: [
          { day: 1, incidentId: 'increasing_unease', culpritId: 'doctor' },
          { day: 2, incidentId: 'foul_evil', culpritId: 'shrine_maiden' },
          { day: 3, incidentId: 'faraway_murder', culpritId: 'shrine_maiden' },
          { day: 4, incidentId: 'butterfly_effect', culpritId: 'boy_student' },
          { day: 5, incidentId: 'murder', culpritId: 'girl_student' },
        ],
        incidentCulpritsByDay: {
          1: 'doctor',
          2: 'shrine_maiden',
          3: 'shrine_maiden',
          4: 'boy_student',
          5: 'girl_student',
        },
        removedMastermindCardIds: [],
        specialRules: [],
      },
    });

    // Day 1：Increasing Unease（doctor 发狂），拒绝选同一人，合法给 shrine_maiden +2 不安、shrine_maiden 不可兼得 -> 给 girl_student +1 阴谋
    state = setupBoardViaGm(state, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'doctor' },
        tokenType: 'paranoia',
        delta: 2,
      }),
    );
    state = runQuietDay(state);
    expect(state.dayState.pendingDecision?.kind).toBe('resolve_incident_choice');
    expect(() =>
      reduce(state, {
        type: 'resolve_incident_choice',
        actorSeat: 'mastermind',
        targetCharacterId: 'shrine_maiden',
        secondaryCharacterId: 'shrine_maiden',
      }),
    ).toThrow(/两名不同/);
    state = step(state, {
      type: 'resolve_incident_choice',
      actorSeat: 'mastermind',
      targetCharacterId: 'shrine_maiden',
      secondaryCharacterId: 'girl_student',
    });
    expect(charOf(state, 'shrine_maiden').paranoia).toBe(2);
    expect(charOf(state, 'girl_student').intrigue).toBe(1);

    // Day 2：Foul Evil（shrine_maiden 不安已达 2）-> 神社 +2 阴谋
    state = runQuietDay(state);
    expect(state.dayState.incidentRecords[2]?.outcome).toBe('resolved');
    expect(state.dayState.locationIntrigue.shrine).toBe(2);

    // Day 3：Faraway Murder（此时全场无人 >= 2 阴谋 -> occurred_no_effect；测完后给 shrine_maiden 2 阴谋再验证可杀自身）
    const fmNoEffect = runQuietDay(state);
    expect(fmNoEffect.dayState.incidentRecords[3]?.outcome).toBe('occurred_no_effect');

    state = setupBoardViaGm(state, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'shrine_maiden' },
        tokenType: 'intrigue',
        delta: 2,
      }),
    );
    state = runQuietDay(state);
    expect(state.dayState.incidentRecords[3]?.outcome).toBe('resolved');
    expect(charOf(state, 'shrine_maiden').alive).toBe(false);

    // Day 4：Butterfly Effect（boy_student 发狂）-> 可给犯人自己 boy_student 放 1 好感（升至 3 防止时间旅行者末日败北）
    state = setupBoardViaGm(state, (s) => {
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'boy_student' },
        tokenType: 'paranoia',
        delta: 2,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'boy_student' },
        tokenType: 'goodwill',
        delta: 2,
      });
      return s;
    });
    state = runQuietDay(state);
    expect(state.dayState.pendingDecision?.kind).toBe('resolve_incident_choice');
    state = step(state, {
      type: 'resolve_incident_choice',
      actorSeat: 'mastermind',
      targetCharacterId: 'boy_student',
      tokenType: 'goodwill',
    });
    expect(charOf(state, 'boy_student').goodwill).toBe(3);
    expect(state.dayState.incidentRecords[4]?.outcome).toBe('resolved');

    // Day 5：Murder（girl_student 发狂，school 同地有 boy_student 与 rich_mans_daughter -> 选杀 rich_mans_daughter）
    // 且末日因 Day 4 发生过蝴蝶效应，主线 Change of Future 必触发 rule_loss！
    state = setupBoardViaGm(state, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'girl_student' },
        tokenType: 'paranoia',
        delta: 3,
      }),
    );
    state = runQuietDay(state);
    expect(state.dayState.pendingDecision?.kind).toBe('resolve_incident_choice');
    state = step(state, {
      type: 'resolve_incident_choice',
      actorSeat: 'mastermind',
      targetCharacterId: 'rich_mans_daughter',
    });
    expect(charOf(state, 'rich_mans_daughter').alive).toBe(false);
    // 伴侣 doctor(loved_one) 立即 +6 不安
    expect(charOf(state, 'doctor').paranoia).toBe(8);
    expect(state.loopState.status).toBe('time_spiral');
    expect(state.loopState.loopHistory[0]?.outcome).toBe('rule_loss');
  });
});
