import { describe, expect, it } from 'vitest';
import {
  createMatch,
  getEffectiveRole,
  hasConspiracyTheoristAbility,
  hasKeyPersonDeathLossAbility,
  reduce,
} from '../index.js';
import {
  advanceToGoodwillAbilities,
  charOf,
  makeCustomMatch,
  playAllCardsForDay,
  playBluffCardsToMastermindAbilities,
  runQuietDay,
  setupBoardViaGm,
  step,
} from './helpers.js';

describe('18 名基础角色全部能力实图纠偏口径逐项核验', () => {
  it('男学生 / 女学生 2 心：仅同区自身以外存活学生 -1 不安，拒绝选自身、非学生与尸体', () => {
    let state = createMatch({
      matchId: 'char-students',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_01_first_script',
    });

    state = setupBoardViaGm(state, (s) => {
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
        target: { kind: 'character', characterId: 'girl_student' },
        tokenType: 'goodwill',
        delta: 2,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'girl_student' },
        tokenType: 'paranoia',
        delta: 2,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'boy_student' },
        tokenType: 'paranoia',
        delta: 1,
      });
      // 把非学生 doctor 也放到 school 测标签拦截
      s = step(s, {
        type: 'gm_override_move_character',
        actorSeat: 'mastermind',
        characterId: 'doctor',
        locationId: 'school',
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'doctor' },
        tokenType: 'paranoia',
        delta: 2,
      });
      return s;
    });

    state = advanceToGoodwillAbilities(state);

    // 拒绝选自身
    expect(() =>
      reduce(state, {
        type: 'request_goodwill_ability',
        actorSeat: 'protagonist_1',
        characterId: 'boy_student',
        abilityId: 'boy_student_calm_student',
        targetCharacterId: 'boy_student',
      }),
    ).toThrow(/自身以外/);

    // 拒绝选非学生 doctor
    expect(() =>
      reduce(state, {
        type: 'request_goodwill_ability',
        actorSeat: 'protagonist_1',
        characterId: 'boy_student',
        abilityId: 'boy_student_calm_student',
        targetCharacterId: 'doctor',
      }),
    ).toThrow(/student/);

    // 合法：男学生 -> 女学生 -1 不安；女学生 -> 男学生 -1 不安
    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'boy_student',
      abilityId: 'boy_student_calm_student',
      targetCharacterId: 'girl_student',
    });
    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'girl_student',
      abilityId: 'girl_student_calm_student',
      targetCharacterId: 'boy_student',
    });
    expect(charOf(state, 'girl_student').paranoia).toBe(1);
    expect(charOf(state, 'boy_student').paranoia).toBe(0);
    // 发动好感能力绝不扣除好感指示物
    expect(charOf(state, 'boy_student').goodwill).toBe(2);
    expect(charOf(state, 'girl_student').goodwill).toBe(2);
  });

  it('大小姐（3 心非 1 心，限学校/都市，含自身 +1 好感）与 偶像（3 心去不安 / 4 心加好感，均限自身以外）', () => {
    let state = createMatch({
      matchId: 'char-rmd-idol',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_05_the_secret_that_was_kept',
    });
    // 剧本 #5 中 rich_mans_daughter 是 witch（强制拒绝），改为自定义令大小姐为 person 以直接验证能力执行
    state = makeCustomMatch({
      secretScenario: {
        scriptId: 'custom-rmd-idol',
        tragedySetId: 'basic_tragedy',
        mainPlotId: 'murder_plan',
        subplotIds: ['a_love_affair', 'threads_of_fate'],
        castCharacterIds: [
          'rich_mans_daughter',
          'pop_idol',
          'boy_student',
          'girl_student',
          'office_worker',
          'doctor',
        ],
        hiddenRolesByCharacter: {
          rich_mans_daughter: 'person',
          pop_idol: 'person',
          boy_student: 'lover',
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

    // 先验证大小姐仅 1 心、2 心时不可发动（严格锁定实图 3 心！）
    state = setupBoardViaGm(state, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'rich_mans_daughter' },
        tokenType: 'goodwill',
        delta: 2,
      }),
    );
    state = advanceToGoodwillAbilities(state);
    expect(() =>
      reduce(state, {
        type: 'request_goodwill_ability',
        actorSeat: 'protagonist_1',
        characterId: 'rich_mans_daughter',
        abilityId: 'rich_mans_daughter_add_goodwill',
        targetCharacterId: 'rich_mans_daughter',
      }),
    ).toThrow(/未达到发动所需 3 心/);

    // 补至 3 心，但先移到 shrine 验证仅限学校或都市
    state = setupBoardViaGm(state, (s) => {
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'rich_mans_daughter' },
        tokenType: 'goodwill',
        delta: 1,
      });
      s = step(s, {
        type: 'gm_override_move_character',
        actorSeat: 'mastermind',
        characterId: 'rich_mans_daughter',
        locationId: 'shrine',
      });
      return s;
    });
    expect(() =>
      reduce(state, {
        type: 'request_goodwill_ability',
        actorSeat: 'protagonist_1',
        characterId: 'rich_mans_daughter',
        abilityId: 'rich_mans_daughter_add_goodwill',
        targetCharacterId: 'rich_mans_daughter',
      }),
    ).toThrow(/学校或都市/);

    // 移回 school 后可对自己（含自身）+1 好感
    state = setupBoardViaGm(state, (s) =>
      step(s, {
        type: 'gm_override_move_character',
        actorSeat: 'mastermind',
        characterId: 'rich_mans_daughter',
        locationId: 'school',
      }),
    );
    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'rich_mans_daughter',
      abilityId: 'rich_mans_daughter_add_goodwill',
      targetCharacterId: 'rich_mans_daughter',
    });
    expect(charOf(state, 'rich_mans_daughter').goodwill).toBe(4);

    // 偶像（city）：3 心同区自身以外 -1 不安、4 心同区自身以外 +1 好感
    state = setupBoardViaGm(state, (s) => {
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'pop_idol' },
        tokenType: 'goodwill',
        delta: 4,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'office_worker' },
        tokenType: 'paranoia',
        delta: 2,
      });
      return s;
    });
    expect(() =>
      reduce(state, {
        type: 'request_goodwill_ability',
        actorSeat: 'protagonist_1',
        characterId: 'pop_idol',
        abilityId: 'pop_idol_remove_paranoia',
        targetCharacterId: 'pop_idol',
      }),
    ).toThrow(/自身以外/);
    expect(() =>
      reduce(state, {
        type: 'request_goodwill_ability',
        actorSeat: 'protagonist_1',
        characterId: 'pop_idol',
        abilityId: 'pop_idol_add_goodwill',
        targetCharacterId: 'pop_idol',
      }),
    ).toThrow(/自身以外/);

    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'pop_idol',
      abilityId: 'pop_idol_remove_paranoia',
      targetCharacterId: 'office_worker',
    });
    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'pop_idol',
      abilityId: 'pop_idol_add_goodwill',
      targetCharacterId: 'office_worker',
    });
    expect(charOf(state, 'office_worker').paranoia).toBe(1);
    expect(charOf(state, 'office_worker').goodwill).toBe(1);
  });

  it('意外因素（第 1 轮禁止、第 2 轮起 3 心自曝且免强制拒绝）、上班族（3 心自曝）与 护士（2 心免拒绝、仅发狂他人）', () => {
    // 剧本 #7：mystery_boy = cultist（强制好感拒绝！），nurse = person，office_worker = person
    let state = createMatch({
      matchId: 'char-mb-nurse-ow',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_07_mirror_passcode',
    });

    state = setupBoardViaGm(state, (s) => {
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'mystery_boy' },
        tokenType: 'goodwill',
        delta: 3,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'office_worker' },
        tokenType: 'goodwill',
        delta: 3,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'nurse' },
        tokenType: 'goodwill',
        delta: 2,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'patient' },
        tokenType: 'paranoia',
        delta: 1, // patient 上限 2，此时尚未发狂
      });
      return s;
    });
    state = advanceToGoodwillAbilities(state);

    // 1. 第 1 轮回严禁发动意外因素 3 心能力（实图定案：不是第二个以上的轮回就不能使用）
    expect(() =>
      reduce(state, {
        type: 'request_goodwill_ability',
        actorSeat: 'protagonist_1',
        characterId: 'mystery_boy',
        abilityId: 'mystery_boy_reveal_self',
      }),
    ).toThrow(/第 2 轮回起/);

    // 2. 上班族 3 心自曝身份
    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'office_worker',
      abilityId: 'office_worker_reveal_self',
    });
    expect(state.loopState.revealedRoles.office_worker).toBe('person');

    // 3. 护士 2 心（非 3 心！）：拒绝选未发狂的 patient（1 < 2），加到 2 发狂后成功 -1 不安
    expect(() =>
      reduce(state, {
        type: 'request_goodwill_ability',
        actorSeat: 'protagonist_1',
        characterId: 'nurse',
        abilityId: 'nurse_calm_panicked',
        targetCharacterId: 'patient',
      }),
    ).toThrow(/发狂角色/);

    state = setupBoardViaGm(state, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'patient' },
        tokenType: 'paranoia',
        delta: 1,
      }),
    );
    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'nurse',
      abilityId: 'nurse_calm_panicked',
      targetCharacterId: 'patient',
    });
    expect(charOf(state, 'patient').paranoia).toBe(1);

    // 4. 检验护士即使持有强制友好拒绝身份（如剧本 #4 中 nurse = cultist），2 心能力也免疫友好拒绝！
    let nurseCultist = createMatch({
      matchId: 'char-nurse-cultist',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_04_lesser_of_two_evils',
    });
    nurseCultist = setupBoardViaGm(nurseCultist, (s) => {
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'nurse' },
        tokenType: 'goodwill',
        delta: 2,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'patient' },
        tokenType: 'paranoia',
        delta: 2,
      });
      return s;
    });
    nurseCultist = advanceToGoodwillAbilities(nurseCultist);
    nurseCultist = step(nurseCultist, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'nurse',
      abilityId: 'nurse_calm_panicked',
      targetCharacterId: 'patient',
    });
    expect(charOf(nurseCultist, 'patient').paranoia).toBe(1);

    // 5. 推进剧本 #7 到第 2 轮回，验证意外因素（邪教徒·强制友好拒绝）3 心成功无视拒绝公开身份！
    state = setupBoardViaGm(state, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'girl_student' },
        tokenType: 'intrigue',
        delta: 2,
      }),
    );
    // 用 GM 结束第 1 轮：让 boy_student 杀 girl_student? 更简单：通过异世界人或连环杀手或走到末日，这里直接跑 7 天结束第 1 轮（sign_with_me 2 阴谋必败）
    state = step(state, { type: 'end_goodwill_abilities', actorSeat: 'protagonist_1' });
    while (state.loopState.status === 'playing') {
      state = runQuietDay(state);
    }
    expect(state.loopState.status).toBe('time_spiral');
    state = step(state, { type: 'start_next_loop', actorSeat: 'protagonist_1' });
    expect(state.loopState.currentLoop).toBe(2);

    state = setupBoardViaGm(state, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'mystery_boy' },
        tokenType: 'goodwill',
        delta: 3,
      }),
    );
    state = advanceToGoodwillAbilities(state);
    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: state.dayState.leaderSeat,
      characterId: 'mystery_boy',
      abilityId: 'mystery_boy_reveal_self',
    });
    expect(state.loopState.revealedRoles.mystery_boy).toBe('cultist');
  });

  it('巫女（3 心限神社去阴谋、5 心同区含自身查身份）、异世界人（4 心杀他人 / 5 心复活）、神格（3 心查任意事件 / 5 心去阴谋）', () => {
    let state = makeCustomMatch({
      secretScenario: {
        scriptId: 'char-shrine-trio',
        tragedySetId: 'basic_tragedy',
        mainPlotId: 'the_sealed_item',
        subplotIds: ['a_love_affair', 'threads_of_fate'],
        castCharacterIds: [
          'shrine_maiden',
          'alien',
          'godly_being',
          'doctor',
          'boy_student',
          'girl_student',
        ],
        hiddenRolesByCharacter: {
          shrine_maiden: 'person',
          alien: 'person',
          godly_being: 'person',
          doctor: 'brain',
          boy_student: 'lover',
          girl_student: 'loved_one',
        },
        entersOnLoopByCharacter: { godly_being: 1 },
        scheduledIncidents: [
          { day: 4, incidentId: 'foul_evil', culpritId: 'doctor' },
        ],
        incidentCulpritsByDay: { 4: 'doctor' },
        removedMastermindCardIds: [],
        specialRules: [],
      },
    });

    state = setupBoardViaGm(state, (s) => {
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'location', locationId: 'shrine' },
        tokenType: 'intrigue',
        delta: 2,
      });
      for (const cid of ['shrine_maiden', 'alien', 'godly_being'] as const) {
        s = step(s, {
          type: 'gm_override_adjust_token',
          actorSeat: 'mastermind',
          target: { kind: 'character', characterId: cid },
          tokenType: 'goodwill',
          delta: 5,
        });
      }
      return s;
    });
    state = advanceToGoodwillAbilities(state);

    // 巫女 3 心去神社阴谋 + 5 心 1/L 查自身身份（含自身！）
    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'shrine_maiden',
      abilityId: 'shrine_maiden_remove_shrine_intrigue',
    });
    expect(state.dayState.locationIntrigue.shrine).toBe(1);
    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'shrine_maiden',
      abilityId: 'shrine_maiden_reveal_role',
      targetCharacterId: 'shrine_maiden',
    });
    expect(state.loopState.revealedRoles.shrine_maiden).toBe('person');

    // 神格 3 心 1/L 可查未来尚未发生的第 4 天事件犯人；5 心去同区版图阴谋
    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'godly_being',
      abilityId: 'godly_being_reveal_culprit',
      incidentDay: 4,
    });
    expect(state.loopState.revealedIncidentCulprits[4]).toBe('doctor');
    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'godly_being',
      abilityId: 'godly_being_remove_intrigue',
      targetLocationId: 'shrine',
    });
    expect(state.dayState.locationIntrigue.shrine).toBe(0);

    // 异世界人 4 心不可杀自身，可杀同区巫女；5 心复活同区巫女尸体
    expect(() =>
      reduce(state, {
        type: 'request_goodwill_ability',
        actorSeat: 'protagonist_1',
        characterId: 'alien',
        abilityId: 'alien_kill_character',
        targetCharacterId: 'alien',
      }),
    ).toThrow(/自身以外/);

    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'alien',
      abilityId: 'alien_kill_character',
      targetCharacterId: 'shrine_maiden',
    });
    expect(charOf(state, 'shrine_maiden').alive).toBe(false);

    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'alien',
      abilityId: 'alien_revive_corpse',
      targetCharacterId: 'shrine_maiden',
    });
    expect(charOf(state, 'shrine_maiden').alive).toBe(true);
    // 复活后保留好感
    expect(charOf(state, 'shrine_maiden').goodwill).toBe(5);
  });

  it('刑警 5 心守护标记（含自身并抵消死亡）、媒体记者 2 心跨区不安与同区阴谋、情报贩子 5 心查支线、大人物领地隔离与 5 心查领地身份', () => {
    // 1. 刑警 5 心给自身放守护标记 + 媒体记者跨区不安 & 同区阴谋 + 情报贩子 5 心
    let state = makeCustomMatch({
      secretScenario: {
        scriptId: 'char-city-crew',
        tragedySetId: 'basic_tragedy',
        mainPlotId: 'the_sealed_item',
        subplotIds: ['a_love_affair', 'threads_of_fate'],
        castCharacterIds: [
          'police_officer',
          'journalist',
          'informer',
          'boss',
          'boy_student',
          'girl_student',
        ],
        hiddenRolesByCharacter: {
          police_officer: 'person',
          journalist: 'person',
          informer: 'person',
          boss: 'brain',
          boy_student: 'lover',
          girl_student: 'loved_one',
        },
        entersOnLoopByCharacter: {},
        bossTurf: 'school',
        scheduledIncidents: [{ day: 1, incidentId: 'murder', culpritId: 'boss' }],
        incidentCulpritsByDay: { 1: 'boss' },
        removedMastermindCardIds: [],
        specialRules: [],
      },
    });

    state = setupBoardViaGm(state, (s) => {
      for (const [cid, gw] of [
        ['police_officer', 5],
        ['journalist', 2],
        ['informer', 5],
        ['boss', 5],
      ] as const) {
        s = step(s, {
          type: 'gm_override_adjust_token',
          actorSeat: 'mastermind',
          target: { kind: 'character', characterId: cid },
          tokenType: 'goodwill',
          delta: gw,
        });
      }
      return s;
    });

    // 先验证大人物（city，领地 school）在剧作家能力阶段作为 Brain 可对领地 school 内角色或版图放阴谋！
    state = playBluffCardsToMastermindAbilities(state);
    state = step(state, {
      type: 'use_mastermind_ability',
      actorSeat: 'mastermind',
      abilityKind: 'brain',
      sourceCharacterId: 'boss',
      target: { kind: 'character', characterId: 'boy_student' }, // boy_student 在 school（领地内）
    });
    expect(charOf(state, 'boy_student').intrigue).toBe(1);

    state = step(state, { type: 'end_mastermind_abilities', actorSeat: 'mastermind' });

    // 刑警 5 心可对自己（含自身！）放守护标记
    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'police_officer',
      abilityId: 'police_officer_place_guard',
      targetCharacterId: 'police_officer',
    });
    expect(charOf(state, 'police_officer').extraGuardMarker).toBe(true);

    // 媒体记者（city）2 心①可跨区给 school 的 girl_student +1 不安；2 心②可给自身 +1 阴谋
    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'journalist',
      abilityId: 'journalist_add_paranoia',
      targetCharacterId: 'girl_student',
    });
    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'journalist',
      abilityId: 'journalist_add_intrigue',
      targetCharacterId: 'journalist',
    });
    expect(charOf(state, 'girl_student').paranoia).toBe(1);
    expect(charOf(state, 'journalist').intrigue).toBe(1);

    // 情报贩子 5 心：点名未启用支线 paranoia_virus -> 两条生效支线均可选，挂起 informer_reveal_subplot
    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'informer',
      abilityId: 'informer_reveal_subplot',
      namedSubplotId: 'paranoia_virus',
    });
    expect(state.dayState.pendingDecision?.kind).toBe('informer_reveal_subplot');
    state = step(state, {
      type: 'informer_select_subplot',
      actorSeat: 'mastermind',
      revealedSubplotId: 'threads_of_fate',
    });
    expect(state.loopState.revealedSubplots).toEqual(['threads_of_fate']);

    // 大人物 5 心（可选拒绝身份 Brain）：剧作家接受后可查领地 school 内的 boy_student；且拒绝查自身
    expect(() =>
      reduce(state, {
        type: 'request_goodwill_ability',
        actorSeat: 'protagonist_1',
        characterId: 'boss',
        abilityId: 'boss_reveal_role_in_turf',
        targetCharacterId: 'boss',
      }),
    ).toThrow(/自身以外/);

    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'boss',
      abilityId: 'boss_reveal_role_in_turf',
      targetCharacterId: 'boy_student',
    });
    expect(state.dayState.pendingDecision?.kind).toBe('resolve_goodwill_refusal');
    state = step(state, {
      type: 'respond_goodwill_refusal',
      actorSeat: 'mastermind',
      accept: true,
    });
    expect(state.loopState.revealedRoles.boy_student).toBe('lover');

    // 验证大人物领地绝不污染物理同地事件 Murder：
    // 把 city 其他人都移走只留 boss（独处 city，领地 school 有 boy_student 和 girl_student）并让 boss 发狂触发 Day 1 Murder
    state = setupBoardViaGm(state, (s) => {
      s = step(s, {
        type: 'gm_override_move_character',
        actorSeat: 'mastermind',
        characterId: 'police_officer',
        locationId: 'hospital',
      });
      s = step(s, {
        type: 'gm_override_move_character',
        actorSeat: 'mastermind',
        characterId: 'journalist',
        locationId: 'hospital',
      });
      s = step(s, {
        type: 'gm_override_move_character',
        actorSeat: 'mastermind',
        characterId: 'informer',
        locationId: 'hospital',
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'boss' },
        tokenType: 'paranoia',
        delta: 4,
      });
      return s;
    });
    state = step(state, { type: 'end_goodwill_abilities', actorSeat: 'protagonist_1' });
    // 因为 Murder 只看物理地点 city（无人与 boss 同处 city），不得通过 Turf 杀 school 的人，故应 occurred_no_effect！
    expect(state.dayState.incidentRecords[1]?.outcome).toBe('occurred_no_effect');
    expect(charOf(state, 'boy_student').alive).toBe(true);
    expect(charOf(state, 'girl_student').alive).toBe(true);
  });

  it('医生双向好感（严格要求带友好拒绝且 goodwill >= 2；仅 paranoia >= 2 绝不可发动！）', () => {
    // 剧本 #1：doctor 是 brain（可选友好拒绝），patient 不在场，移 boy_student 到 hospital 同地
    let state = createMatch({
      matchId: 'char-doctor-bidirectional',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_01_first_script',
    });
    state = setupBoardViaGm(state, (s) => {
      s = step(s, {
        type: 'gm_override_move_character',
        actorSeat: 'mastermind',
        characterId: 'boy_student',
        locationId: 'hospital',
      });
      // 故意只给医生 2 点不安、1 点好感：必须被拦截！
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'doctor' },
        tokenType: 'paranoia',
        delta: 2,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'doctor' },
        tokenType: 'goodwill',
        delta: 1,
      });
      return s;
    });

    state = playBluffCardsToMastermindAbilities(state);

    // 仅 paranoia >= 2 但 goodwill = 1 < 2 -> 必须拒绝！
    expect(() =>
      reduce(state, {
        type: 'use_mastermind_ability',
        actorSeat: 'mastermind',
        abilityKind: 'doctor_bidirectional',
        target: { kind: 'character', characterId: 'boy_student' },
        paranoiaDelta: 1,
      }),
    ).toThrow(/需至少 2 点好感/);

    // 补至 goodwill = 2，清零 paranoia = 0 -> 即使不安为 0，只要 goodwill >= 2 且带友好拒绝即可发动！
    state = setupBoardViaGm(state, (s) => {
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'doctor' },
        tokenType: 'goodwill',
        delta: 1,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'doctor' },
        tokenType: 'paranoia',
        delta: -2,
      });
      return s;
    });
    expect(charOf(state, 'doctor').paranoia).toBe(0);
    expect(charOf(state, 'doctor').goodwill).toBe(2);

    // 不可对医生自身发动
    expect(() =>
      reduce(state, {
        type: 'use_mastermind_ability',
        actorSeat: 'mastermind',
        abilityKind: 'doctor_bidirectional',
        target: { kind: 'character', characterId: 'doctor' },
        paranoiaDelta: 1,
      }),
    ).toThrow(/自身以外/);

    // 合法对同地 boy_student +1 不安
    state = step(state, {
      type: 'use_mastermind_ability',
      actorSeat: 'mastermind',
      abilityKind: 'doctor_bidirectional',
      target: { kind: 'character', characterId: 'boy_student' },
      paranoiaDelta: 1,
    });
    expect(charOf(state, 'boy_student').paranoia).toBe(1);

    // 若医生没有友好拒绝身份（如剧本 #2 中 doctor = key_person），即使 goodwill >= 2 也严禁发动
    let noRefusalDoc = createMatch({
      matchId: 'char-doctor-no-refusal',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_02_prevailing_secrecy',
    });
    noRefusalDoc = setupBoardViaGm(noRefusalDoc, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'doctor' },
        tokenType: 'goodwill',
        delta: 3,
      }),
    );
    noRefusalDoc = playBluffCardsToMastermindAbilities(noRefusalDoc);
    expect(() =>
      reduce(noRefusalDoc, {
        type: 'use_mastermind_ability',
        actorSeat: 'mastermind',
        abilityKind: 'doctor_bidirectional',
        target: { kind: 'character', characterId: 'patient' },
        paranoiaDelta: 1,
      }),
    ).toThrow(/不具备好感拒绝/);
  });

  it('手下（每轮剧作家选起点 + 3 心本轮压制自身事件 + 防止主角越权抢选起点）', () => {
    // 剧本 #8 含 henchman（Day 2 foul_evil 犯人），未传 initialHenchmanLocation 时应挂起由剧作家选点
    let state = createMatch({
      matchId: 'char-henchman',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_08_those_with_antibodies',
    });
    expect(state.dayState.pendingDecision?.kind).toBe('choose_henchman_location');
    // 非剧作家不可选点
    expect(() =>
      reduce(state, {
        type: 'choose_henchman_location',
        actorSeat: 'protagonist_1',
        locationId: 'school',
      }),
    ).toThrow(/仅剧作家/);

    state = step(state, {
      type: 'choose_henchman_location',
      actorSeat: 'mastermind',
      locationId: 'school',
    });
    expect(charOf(state, 'henchman').location).toBe('school');
    expect(state.dayState.phase).toBe('mastermind_play');

    // Day 1 给手下 3 好感并发动 3 心压制自身事件，验证 Day 2 即使手下发狂（paranoia >= 1）foul_evil 也不触发！
    state = setupBoardViaGm(state, (s) => {
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'henchman' },
        tokenType: 'goodwill',
        delta: 3,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'henchman' },
        tokenType: 'paranoia',
        delta: 2,
      });
      return s;
    });
    state = advanceToGoodwillAbilities(state);
    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'henchman',
      abilityId: 'henchman_suppress_incidents',
    });
    expect(charOf(state, 'henchman').incidentSuppressedThisLoop).toBe(true);

    // 结束 Day 1（Day 1 大小姐不安 0 不触发）并推进 Day 2
    state = step(state, { type: 'end_goodwill_abilities', actorSeat: 'protagonist_1' });
    expect(state.dayState.currentDay).toBe(2);
    state = runQuietDay(state);
    expect(state.dayState.incidentRecords[2]?.outcome).toBe('not_triggered');
    expect(state.dayState.locationIntrigue.shrine).toBe(0);

    // 跑到轮回结束进入 time_spiral（因末日手下好感 3 > 2 且无蝴蝶效应，先清掉手下好感促成末日败北）
    state = setupBoardViaGm(state, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'henchman' },
        tokenType: 'goodwill',
        delta: -3,
      }),
    );
    state = runQuietDay(state); // Day 3
    state = runQuietDay(state, { skipDayEndOptional: false }); // Day 4 末日，手下时间旅行者好感 0 <= 2
    state = step(state, {
      type: 'resolve_day_end_ability',
      actorSeat: 'mastermind',
      choice: { kind: 'time_traveler_low_goodwill_loss', sourceCharacterId: 'henchman' },
    });
    expect(state.loopState.status).toBe('time_spiral');

    // 安全权限校验：主角调用 start_next_loop 时即便恶意传入 henchmanLocation，也绝不能替剧作家决定手下起点！
    const loop2 = step(state, {
      type: 'start_next_loop',
      actorSeat: 'protagonist_1',
      henchmanLocation: 'hospital',
    });
    expect(loop2.dayState.pendingDecision?.kind).toBe('choose_henchman_location');
  });

  it('好感拒绝（可选与强制）：拒绝消耗当日与 1/L 次数、绝不消耗好感，且不阻断其他角色以其为目标', () => {
    // 剧本 #5：rich_mans_daughter = witch（强制拒绝）
    let state = createMatch({
      matchId: 'char-refusal',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_05_the_secret_that_was_kept',
    });
    state = setupBoardViaGm(state, (s) => {
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'rich_mans_daughter' },
        tokenType: 'goodwill',
        delta: 3,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'pop_idol' },
        tokenType: 'goodwill',
        delta: 4,
      });
      s = step(s, {
        type: 'gm_override_move_character',
        actorSeat: 'mastermind',
        characterId: 'pop_idol',
        locationId: 'school',
      });
      return s;
    });
    state = advanceToGoodwillAbilities(state);

    // 大小姐（女巫）发动 3 心能力 -> 被强制拒绝，好感保持 3 不减，且当日已计入使用不可再次发动
    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'rich_mans_daughter',
      abilityId: 'rich_mans_daughter_add_goodwill',
      targetCharacterId: 'class_rep',
    });
    expect(charOf(state, 'class_rep').goodwill).toBe(0);
    expect(charOf(state, 'rich_mans_daughter').goodwill).toBe(3);
    expect(() =>
      reduce(state, {
        type: 'request_goodwill_ability',
        actorSeat: 'protagonist_1',
        characterId: 'rich_mans_daughter',
        abilityId: 'rich_mans_daughter_add_goodwill',
        targetCharacterId: 'class_rep',
      }),
    ).toThrow(/当日已使用过/);

    // 偶像（非拒绝身份）仍可以大小姐（女巫）为目标发动 4 心 +1 好感！
    state = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'pop_idol',
      abilityId: 'pop_idol_add_goodwill',
      targetCharacterId: 'rich_mans_daughter',
    });
    expect(charOf(state, 'rich_mans_daughter').goodwill).toBe(4);
  });
});

describe('R-07：Paranoia Virus（>=3 实时双向转化与复原）& An Unsettling Rumor（剧作家能力阶段 1/L）', () => {
  it('Paranoia Virus：person 不安=2 不转化，>=3 实时转 serial_killer 独处必杀，降回 <3 立即复原为 person，final_guess 按原始 person 核对', () => {
    let state = makeCustomMatch({
      maxLoops: 2,
      daysPerLoop: 3,
      secretScenario: {
        scriptId: 'r07-paranoia-virus',
        tragedySetId: 'basic_tragedy',
        mainPlotId: 'the_sealed_item',
        subplotIds: ['paranoia_virus', 'threads_of_fate'],
        castCharacterIds: ['boy_student', 'girl_student', 'shrine_maiden', 'informer'],
        hiddenRolesByCharacter: {
          boy_student: 'person',
          girl_student: 'person',
          shrine_maiden: 'brain',
          informer: 'conspiracy_theorist',
        },
        entersOnLoopByCharacter: {},
        scheduledIncidents: [],
        incidentCulpritsByDay: {},
        removedMastermindCardIds: [],
        specialRules: [],
      },
    });

    // 1. 不安 = 2 时仍是 person（严禁 >3 或 <3 误判）
    state = setupBoardViaGm(state, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'boy_student' },
        tokenType: 'paranoia',
        delta: 2,
      }),
    );
    expect(getEffectiveRole(state, 'boy_student')).toBe('person');

    // 2. 不安 = 3（>= 3！）时实时转为 serial_killer；且非 person（shrine_maiden = brain）不安 = 3 绝不转化
    state = setupBoardViaGm(state, (s) => {
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'boy_student' },
        tokenType: 'paranoia',
        delta: 1,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'shrine_maiden' },
        tokenType: 'paranoia',
        delta: 3,
      });
      return s;
    });
    expect(getEffectiveRole(state, 'boy_student')).toBe('serial_killer');
    expect(getEffectiveRole(state, 'shrine_maiden')).toBe('brain');

    // 3. 同轮回内把 boy_student 不安降回 2（< 3）-> 立即复原为 person，独处夜晚绝不杀 girl_student！
    const revertedState = setupBoardViaGm(state, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'boy_student' },
        tokenType: 'paranoia',
        delta: -1,
      }),
    );
    expect(getEffectiveRole(revertedState, 'boy_student')).toBe('person');
    const afterQuietDay1 = runQuietDay(revertedState);
    expect(charOf(afterQuietDay1, 'girl_student').alive).toBe(true);

    // 4. 保持 boy_student 不安 = 3，与 girl_student 独处 school -> 夜晚 day_end 必杀 girl_student！
    const afterKillerDay1 = runQuietDay(state);
    expect(charOf(afterKillerDay1, 'girl_student').alive).toBe(false);

    // 5. 神社叠 2 阴谋使第 1 轮回失败进入 Time Spiral -> 直接进 Final Guess -> boy_student 必须按原始 person 核对！
    let fgState = setupBoardViaGm(afterKillerDay1, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'location', locationId: 'shrine' },
        tokenType: 'intrigue',
        delta: 2,
      }),
    );
    fgState = runQuietDay(fgState); // Day 2
    fgState = runQuietDay(fgState); // Day 3 末日 -> the_sealed_item 失败 -> time_spiral
    expect(fgState.loopState.status).toBe('time_spiral');
    fgState = step(fgState, { type: 'enter_final_guess', actorSeat: 'protagonist_1' });
    expect(fgState.loopState.status).toBe('final_guess');
    // 盘面已重置，boy_student 不安清零、有效身份恢复为 person
    expect(charOf(fgState, 'boy_student').paranoia).toBe(0);
    expect(getEffectiveRole(fgState, 'boy_student')).toBe('person');

    // 猜 boy_student 为 serial_killer 必败；猜 person 必中
    const wrongGuess = step(fgState, {
      type: 'submit_final_guess_character',
      actorSeat: 'protagonist_1',
      characterId: 'boy_student',
      roleId: 'serial_killer',
    });
    expect(wrongGuess.loopState.status).toBe('mastermind_win');

    const rightGuess = step(fgState, {
      type: 'submit_final_guess',
      actorSeat: 'protagonist_1',
      guesses: {
        boy_student: 'person',
        girl_student: 'person',
        shrine_maiden: 'brain',
        informer: 'conspiracy_theorist',
      },
    });
    expect(rightGuess.loopState.status).toBe('protagonists_win');
  });

  it('An Unsettling Rumor：在 mastermind_abilities 给任意地点 +1 阴谋且每轮限 1 次', () => {
    let state = createMatch({
      matchId: 'r07-unsettling-rumor',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_02_prevailing_secrecy',
    });

    state = playBluffCardsToMastermindAbilities(state);
    state = step(state, {
      type: 'use_mastermind_ability',
      actorSeat: 'mastermind',
      abilityKind: 'an_unsettling_rumor',
      target: { kind: 'location', locationId: 'school' },
    });
    expect(state.dayState.locationIntrigue.school).toBe(1);

    // 同日不可再用
    expect(() =>
      reduce(state, {
        type: 'use_mastermind_ability',
        actorSeat: 'mastermind',
        abilityKind: 'an_unsettling_rumor',
        target: { kind: 'location', locationId: 'hospital' },
      }),
    ).toThrow(/本轮回已使用过/);

    // 推进到 Day 2 同一轮回内仍不可再用
    state = step(state, { type: 'end_mastermind_abilities', actorSeat: 'mastermind' });
    state = step(state, { type: 'end_goodwill_abilities', actorSeat: 'protagonist_1' });
    expect(state.dayState.currentDay).toBe(2);
    state = playBluffCardsToMastermindAbilities(state);
    expect(() =>
      reduce(state, {
        type: 'use_mastermind_ability',
        actorSeat: 'mastermind',
        abilityKind: 'an_unsettling_rumor',
        target: { kind: 'location', locationId: 'hospital' },
      }),
    ).toThrow(/本轮回已使用过/);
  });
});

describe('全部核心身份能力（Lover/Loved One、Time Traveler、Factor 双阈值、Killer、Friend、各主线末日条件）', () => {
  it('Lover / Loved One 伴侣死亡实时 +6 不安，Loved One 3 不安 + 1 阴谋夜间杀主角（protagonists_killed）', () => {
    // 剧本 #3：office_worker = lover，class_rep = loved_one
    let state = createMatch({
      matchId: 'role-lovers',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_03_young_womens_battlefield',
    });
    // 把 class_rep 放 1 阴谋，把 office_worker 移到 shrine 与连环杀手 informer 独处
    state = setupBoardViaGm(state, (s) => {
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'class_rep' },
        tokenType: 'intrigue',
        delta: 1,
      });
      s = step(s, {
        type: 'gm_override_move_character',
        actorSeat: 'mastermind',
        characterId: 'shrine_maiden',
        locationId: 'hospital',
      });
      s = step(s, {
        type: 'gm_override_move_character',
        actorSeat: 'mastermind',
        characterId: 'informer',
        locationId: 'shrine',
      });
      s = step(s, {
        type: 'gm_override_move_character',
        actorSeat: 'mastermind',
        characterId: 'office_worker',
        locationId: 'shrine',
      });
      return s;
    });

    // Day 1 夜晚：连环杀手 informer 强制杀 office_worker (Lover) -> class_rep (Loved One) 立即 +6 不安 -> 满足 >=3 不安 & >=1 阴谋，弹出可选杀主角！
    state = runQuietDay(state, { skipDayEndOptional: false });
    expect(charOf(state, 'office_worker').alive).toBe(false);
    expect(charOf(state, 'class_rep').paranoia).toBe(6);
    expect(state.dayState.pendingDecision?.kind).toBe('resolve_day_end_optional');

    const res = reduce(state, {
      type: 'resolve_day_end_ability',
      actorSeat: 'mastermind',
      choice: { kind: 'loved_one_kill_protagonists', sourceCharacterId: 'class_rep' },
    });
    expect(res.nextState.loopState.status).toBe('time_spiral');
    expect(res.nextState.loopState.loopHistory[0]?.outcome).toBe('protagonists_killed');
  });

  it('Time Traveler 免疫死亡、强制忽略 Forbid Goodwill，末日好感 <= 2 可选 rule_loss', () => {
    // 剧本 #6：boy_student = time_traveler
    let state = createMatch({
      matchId: 'role-time-traveler',
      mode: 'auto',
      playerCount: 4,
      daysPerLoop: 2,
      scriptId: 'script_06_the_future_of_the_gods',
    });

    // 1. 行动牌验证：剧作家对 boy_student 打 Forbid Goodwill，主角打 Goodwill +2 -> 强制忽略禁止，boy_student 获得 +2 好感！
    state = playAllCardsForDay(
      state,
      [
        { cardId: 'mm_forbid_goodwill', target: { kind: 'character', characterId: 'boy_student' } },
        { cardId: 'mm_paranoia_plus_1_a', target: { kind: 'location', locationId: 'shrine' } },
        { cardId: 'mm_paranoia_minus_1', target: { kind: 'location', locationId: 'city' } },
      ],
      {
        deck_0: {
          cardId: 'deck0_goodwill_plus_2',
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
    expect(charOf(state, 'boy_student').goodwill).toBe(2);

    // 2. 不死特性验证：把连环杀手 office_worker 移去与 boy_student 独处（把 rich_mans_daughter 移走），夜晚连环杀手杀不死时间旅行者！
    state = setupBoardViaGm(state, (s) => {
      s = step(s, {
        type: 'gm_override_move_character',
        actorSeat: 'mastermind',
        characterId: 'rich_mans_daughter',
        locationId: 'hospital',
      });
      s = step(s, {
        type: 'gm_override_move_character',
        actorSeat: 'mastermind',
        characterId: 'office_worker',
        locationId: 'school',
      });
      return s;
    });
    state = step(state, { type: 'end_mastermind_abilities', actorSeat: 'mastermind' });
    state = step(state, { type: 'end_goodwill_abilities', actorSeat: 'protagonist_1' });
    expect(charOf(state, 'boy_student').alive).toBe(true);
    expect(state.dayState.currentDay).toBe(2);

    // 3. 末日（Day 2）boy_student 好感 = 2 <= 2，弹出可选 time_traveler_low_goodwill_loss
    state = runQuietDay(state, { skipDayEndOptional: false });
    expect(state.dayState.pendingDecision?.kind).toBe('resolve_day_end_optional');
    state = step(state, {
      type: 'resolve_day_end_ability',
      actorSeat: 'mastermind',
      choice: { kind: 'time_traveler_low_goodwill_loss', sourceCharacterId: 'boy_student' },
    });
    expect(state.loopState.status).toBe('time_spiral');
    expect(state.loopState.loopHistory[0]?.outcome).toBe('rule_loss');
  });

  it('Factor 双阈值实时变身且降回 <2 实时失能（学校>=2 获误导者能力、都市>=2 获关键人物死亡败北），且不改变身份', () => {
    // 剧本 #7：rich_mans_daughter = factor，girl_student = key_person，主线 sign_with_me
    let state = createMatch({
      matchId: 'role-factor',
      mode: 'auto',
      playerCount: 4,
      daysPerLoop: 2,
      scriptId: 'script_07_mirror_passcode',
    });

    expect(hasConspiracyTheoristAbility(state, 'rich_mans_daughter')).toBe(false);
    expect(hasKeyPersonDeathLossAbility(state, 'rich_mans_daughter')).toBe(false);

    // 学校 2 阴谋 -> 获误导者能力；降回 1 阴谋 -> 实时失能
    state = setupBoardViaGm(state, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'location', locationId: 'school' },
        tokenType: 'intrigue',
        delta: 2,
      }),
    );
    expect(hasConspiracyTheoristAbility(state, 'rich_mans_daughter')).toBe(true);

    const mmPhase = playBluffCardsToMastermindAbilities(state);
    const usedFactorCT = step(mmPhase, {
      type: 'use_mastermind_ability',
      actorSeat: 'mastermind',
      abilityKind: 'factor_conspiracy_theorist',
      sourceCharacterId: 'rich_mans_daughter',
      target: { kind: 'character', characterId: 'boy_student' },
    });
    expect(charOf(usedFactorCT, 'boy_student').paranoia).toBe(1);

    // 降回学校阴谋 = 1 -> 立即失能，无法再发动 factor_conspiracy_theorist
    const loweredSchool = setupBoardViaGm(mmPhase, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'location', locationId: 'school' },
        tokenType: 'intrigue',
        delta: -1,
      }),
    );
    expect(hasConspiracyTheoristAbility(loweredSchool, 'rich_mans_daughter')).toBe(false);
    expect(() =>
      reduce(loweredSchool, {
        type: 'use_mastermind_ability',
        actorSeat: 'mastermind',
        abilityKind: 'factor_conspiracy_theorist',
        sourceCharacterId: 'rich_mans_daughter',
        target: { kind: 'character', characterId: 'boy_student' },
      }),
    ).toThrow(/不具备该剧作家能力/);

    // 都市 2 阴谋 -> 获关键人物死亡即败北能力；且不改变身份（即使给大小姐放 2 阴谋也不会触发 Sign with Me!）
    let cityFactor = setupBoardViaGm(state, (s) => {
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'location', locationId: 'city' },
        tokenType: 'intrigue',
        delta: 2,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'rich_mans_daughter' },
        tokenType: 'intrigue',
        delta: 2,
      });
      return s;
    });
    expect(hasKeyPersonDeathLossAbility(cityFactor, 'rich_mans_daughter')).toBe(true);
    // 走完 2 天（girl_student 0 阴谋，大小姐 2 阴谋且未死）-> Sign with Me! 不把 Factor 当 Key Person -> 主角获胜！
    let winBranch = runQuietDay(cityFactor);
    winBranch = runQuietDay(winBranch);
    expect(winBranch.loopState.status).toBe('protagonists_win');

    // 而如果在都市 >=2 阴谋时让大小姐死亡（用异世界人或谋杀或医院事件，这里把大小姐移入 hospital 并触发医院 1 阴谋），则立即触发 rule_loss！
    let killFactor = makeCustomMatch({
      secretScenario: {
        scriptId: 'factor-city-death',
        tragedySetId: 'basic_tragedy',
        mainPlotId: 'the_sealed_item',
        subplotIds: ['unknown_factor_x', 'threads_of_fate'],
        castCharacterIds: ['rich_mans_daughter', 'doctor', 'boy_student'],
        hiddenRolesByCharacter: {
          rich_mans_daughter: 'factor',
          doctor: 'brain',
          boy_student: 'cultist',
        },
        entersOnLoopByCharacter: {},
        scheduledIncidents: [{ day: 1, incidentId: 'suicide', culpritId: 'rich_mans_daughter' }],
        incidentCulpritsByDay: { 1: 'rich_mans_daughter' },
        removedMastermindCardIds: [],
        specialRules: [],
      },
    });
    killFactor = setupBoardViaGm(killFactor, (s) => {
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'location', locationId: 'city' },
        tokenType: 'intrigue',
        delta: 2,
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'rich_mans_daughter' },
        tokenType: 'paranoia',
        delta: 1,
      });
      return s;
    });
    killFactor = runQuietDay(killFactor);
    expect(charOf(killFactor, 'rich_mans_daughter').alive).toBe(false);
    expect(killFactor.loopState.status).toBe('time_spiral');
    expect(killFactor.loopState.loopHistory[0]?.outcome).toBe('rule_loss');
  });

  it('主线末日条件全覆：Light of the Avenger / A Place to Protect / Giant Time Bomb（神格未入场仍炸神社）', () => {
    // 1. Light of the Avenger（Brain 起点 >=2 阴谋）
    let loa = makeCustomMatch({
      maxLoops: 2,
      daysPerLoop: 1,
      secretScenario: {
        scriptId: 'plot-loa',
        tragedySetId: 'first_steps',
        mainPlotId: 'light_of_the_avenger',
        subplotIds: ['shadow_of_the_ripper'],
        castCharacterIds: ['doctor', 'shrine_maiden', 'police_officer'],
        hiddenRolesByCharacter: {
          doctor: 'brain',
          shrine_maiden: 'serial_killer',
          police_officer: 'conspiracy_theorist',
        },
        entersOnLoopByCharacter: {},
        scheduledIncidents: [],
        incidentCulpritsByDay: {},
        removedMastermindCardIds: [],
        specialRules: [],
      },
    });
    loa = setupBoardViaGm(loa, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'location', locationId: 'hospital' },
        tokenType: 'intrigue',
        delta: 2,
      }),
    );
    loa = runQuietDay(loa);
    expect(loa.loopState.status).toBe('time_spiral');
    expect(loa.loopState.loopHistory[0]?.outcome).toBe('rule_loss');

    // 2. A Place to Protect（School >=2 阴谋）
    let ptp = createMatch({
      matchId: 'plot-ptp',
      mode: 'auto',
      playerCount: 4,
      daysPerLoop: 1,
      scriptId: 'script_02_prevailing_secrecy',
    });
    ptp = setupBoardViaGm(ptp, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'location', locationId: 'school' },
        tokenType: 'intrigue',
        delta: 2,
      }),
    );
    ptp = runQuietDay(ptp);
    expect(ptp.loopState.status).toBe('time_spiral');
    expect(ptp.loopState.loopHistory[0]?.outcome).toBe('rule_loss');

    // 3. Giant Time Bomb in Script #10（第 1 轮回神格未入场，但神社作为女巫初始地 >=2 阴谋末日仍必败！）
    let gtb = createMatch({
      matchId: 'plot-gtb-s10',
      mode: 'auto',
      playerCount: 4,
      daysPerLoop: 1,
      scriptId: 'script_10_neverending_happy_and_sad_story',
    });
    expect(charOf(gtb, 'godly_being').onBoard).toBe(false);
    gtb = setupBoardViaGm(gtb, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'location', locationId: 'shrine' },
        tokenType: 'intrigue',
        delta: 2,
      }),
    );
    gtb = runQuietDay(gtb);
    expect(gtb.loopState.status).toBe('time_spiral');
    expect(gtb.loopState.loopHistory[0]?.outcome).toBe('rule_loss');
  });
});
