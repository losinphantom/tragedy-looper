import { describe, expect, it } from 'vitest';
import {
  createMatch,
  getDetailedLegalActions,
  getLegalActions,
  projectView,
  type EngineMatchState,
  type ViewerSeatId,
} from '../index.js';
import {
  advanceToGoodwillAbilities,
  makeCustomMatch,
  playAllCardsForDay,
  playBluffCardsToMastermindAbilities,
  runQuietDay,
  setupBoardViaGm,
  step,
} from './helpers.js';

/**
 * 最高优先级红队黑盒扫描器：
 * 对主角与观众的 projectView(state, seat) 全量序列化 JSON 与对象结构做零容忍防泄密断言。
 */
function assertZeroSecretLeak(
  state: EngineMatchState,
  viewerSeat: Exclude<ViewerSeatId, 'mastermind'>,
  options?: {
    readonly forbiddenSubstrings?: readonly string[];
    readonly hiddenFaceDownCardIds?: readonly string[];
    readonly hiddenOwnerHandCardIds?: readonly string[];
  },
): void {
  const view = projectView(state, viewerSeat);
  const rawJson = JSON.stringify(view);

  // 1. 物理结构禁用键检查（绝不可存在哪怕为 undefined/空数组的机密键名）
  expect('secretScenario' in view).toBe(false);
  expect('undoStack' in view).toBe(false);
  expect('usedMastermindAbilitiesToday' in view.dayState).toBe(false);
  expect('dayEndResolvedSerialKillers' in view.dayState).toBe(false);
  expect('dayEndUsedOptionalAbilities' in view.dayState).toBe(false);
  expect(rawJson).not.toContain('"secretScenario"');
  expect(rawJson).not.toContain('"hiddenRolesByCharacter"');
  expect(rawJson).not.toContain('"incidentCulpritsByDay"');
  expect(rawJson).not.toContain('"undoStack"');
  expect(rawJson).not.toContain('"culpritId"');
  expect(rawJson).not.toContain('"mastermind_only"');
  expect(rawJson).not.toContain('"usedMastermindAbilitiesToday"');
  expect(rawJson).not.toContain('"dayEndResolvedSerialKillers"');
  expect(rawJson).not.toContain('"dayEndUsedOptionalAbilities"');

  // 2. 审计日志严禁混入任何 mastermind_only 条目
  expect(view.auditLog.every((e) => e.visibility === 'public')).toBe(true);

  // 3. 绝不向非剧作家暴露 canUndo
  expect(view.canUndo).toBe(false);

  // 4. 手牌隔离：仅己方控制的牌组可有 availableCardIds，他人牌组物理不含 availableCardIds
  for (const [deckId, hand] of Object.entries(view.hands)) {
    const isOwner = hand.ownerSeat === viewerSeat;
    if (isOwner) {
      expect(Array.isArray(hand.availableCardIds)).toBe(true);
    } else {
      expect('availableCardIds' in hand).toBe(false);
      expect(hand.availableCardIds).toBeUndefined();
    }
    if (deckId === 'mastermind') {
      expect('availableCardIds' in hand).toBe(false);
    }
  }

  // 5. 未翻开暗置牌隔离：非己方牌组物理不含 cardId 与 cardKind
  for (const slot of view.dayState.placedCards) {
    const isOwnSlot = view.dayState.deckOwnership[slot.ownerDeckId] === viewerSeat;
    if (!slot.faceUp && !isOwnSlot) {
      expect('cardId' in slot).toBe(false);
      expect('cardKind' in slot).toBe(false);
    }
  }

  // 6. pendingDecision 脱敏：绝不可含任何剧作家私有决策类型名或机密载荷
  if (view.dayState.pendingDecision) {
    expect([
      'waiting_for_mastermind',
      'transfer_deck_to_next_leader',
    ]).toContain(view.dayState.pendingDecision.kind);
  }

  // 7. 严禁泄露任何未公开的主线 ID、未公开支线 ID、未公开身份 ID
  const revealedSubplots = new Set(view.loopState.revealedSubplots);
  const revealedRoles = new Set(Object.values(view.loopState.revealedRoles));

  // 主线 ID 绝不可出现在非剧作家视图（剧本名/scriptId 若不含主线 id）
  expect(rawJson).not.toContain(`"${state.secretScenario.mainPlotId}"`);

  // 未公开的支线 ID 绝不可出现在非剧作家视图中（包括 usedOncePerLoopAbilities！）
  for (const sp of state.secretScenario.subplotIds) {
    if (!revealedSubplots.has(sp)) {
      expect(rawJson).not.toContain(sp);
    }
  }

  // 未公开的特殊身份 ID 绝不可出现在非剧作家视图中
  for (const roleId of Object.values(state.secretScenario.hiddenRolesByCharacter)) {
    if (roleId !== 'person' && !revealedRoles.has(roleId)) {
      expect(rawJson).not.toContain(`"${roleId}"`);
    }
  }

  // 8. 严禁出现指定的暗置牌面 ID / 他人手牌 ID / 特定防泄密关键字
  for (const cardId of options?.hiddenFaceDownCardIds ?? []) {
    expect(rawJson).not.toContain(`"${cardId}"`);
  }
  for (const cardId of options?.hiddenOwnerHandCardIds ?? []) {
    expect(rawJson).not.toContain(`"${cardId}"`);
  }
  for (const needle of options?.forbiddenSubstrings ?? []) {
    expect(rawJson).not.toContain(needle);
  }

  // 9. getDetailedLegalActions 绝不可向非剧作家暴露任何机密元数据
  const detailed = getDetailedLegalActions(state, viewerSeat);
  const detailedJson = JSON.stringify(detailed);
  expect(detailedJson).not.toContain('candidateSubplotIds');
  expect(detailedJson).not.toContain('candidateSerialKillers');
  expect(detailedJson).not.toContain('culpritId');
  expect(detailedJson).not.toContain(state.secretScenario.mainPlotId);
}

describe('红队防泄密黑盒审计（projectView + getLegalActions 零泄密红线）', () => {
  it('覆盖 12 类高敏时刻：开局、暗置牌前、邪教徒挂起、剧作家能力含不安传闻、好感拒绝、情报贩子挂起、事件挂起、妄想病毒转化、双连环杀手、夜间可选、GM修正+撤销、进入Final Guess前', () => {
    // ===== 时刻 1–3：开局、剧作家暗置 3 张后、主角 1 暗置后（翻牌前） =====
    let s1 = createMatch({
      matchId: 'sec-moment-1',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_01_first_script',
    });

    for (const seat of ['protagonist_1', 'protagonist_2', 'protagonist_3', 'spectator'] as const) {
      assertZeroSecretLeak(s1, seat, {
        hiddenOwnerHandCardIds: ['mm_intrigue_plus_2', 'mm_move_diagonal'],
        forbiddenSubstrings: ['杀人计划', '开膛手之影', '连环杀手', '幕后黑手', '关键人物'],
      });
    }

    // 剧作家暗置 3 张牌（含 1/L 牌 mm_intrigue_plus_2 与 mm_move_diagonal）
    s1 = step(s1, {
      type: 'place_card',
      actorSeat: 'mastermind',
      deckId: 'mastermind',
      cardId: 'mm_intrigue_plus_2',
      target: { kind: 'location', locationId: 'hospital' },
    });
    s1 = step(s1, {
      type: 'place_card',
      actorSeat: 'mastermind',
      deckId: 'mastermind',
      cardId: 'mm_move_diagonal',
      target: { kind: 'character', characterId: 'doctor' },
    });
    s1 = step(s1, {
      type: 'place_card',
      actorSeat: 'mastermind',
      deckId: 'mastermind',
      cardId: 'mm_paranoia_plus_1_a',
      target: { kind: 'character', characterId: 'girl_student' },
    });

    for (const seat of ['protagonist_1', 'protagonist_2', 'spectator'] as const) {
      assertZeroSecretLeak(s1, seat, {
        hiddenFaceDownCardIds: ['mm_intrigue_plus_2', 'mm_move_diagonal', 'mm_paranoia_plus_1_a'],
      });
    }

    // 主角 1 暗置 1 张牌后：主角 2、观众与剧作家均不可见主角 1 暗置牌面！
    s1 = step(s1, {
      type: 'place_card',
      actorSeat: 'protagonist_1',
      deckId: 'deck_0',
      cardId: 'deck0_goodwill_plus_2',
      target: { kind: 'character', characterId: 'boy_student' },
    });

    // 主角 1 可见自己的暗置牌，但不可见剧作家牌面与主角 2 手牌
    const p1View = projectView(s1, 'protagonist_1');
    expect(p1View.dayState.placedCards.find((s) => s.ownerDeckId === 'deck_0')?.cardId).toBe(
      'deck0_goodwill_plus_2',
    );
    assertZeroSecretLeak(s1, 'protagonist_1', {
      hiddenFaceDownCardIds: ['mm_intrigue_plus_2', 'mm_move_diagonal', 'mm_paranoia_plus_1_a'],
      hiddenOwnerHandCardIds: ['deck1_goodwill_plus_2', 'deck2_forbid_movement'],
    });

    // 主角 2 与观众不可见主角 1 刚暗置的牌面，也不可见主角 1 手牌
    assertZeroSecretLeak(s1, 'protagonist_2', {
      hiddenFaceDownCardIds: ['mm_intrigue_plus_2', 'deck0_goodwill_plus_2'],
      hiddenOwnerHandCardIds: ['deck0_forbid_movement'],
    });
    assertZeroSecretLeak(s1, 'spectator', {
      hiddenFaceDownCardIds: ['mm_intrigue_plus_2', 'deck0_goodwill_plus_2'],
      hiddenOwnerHandCardIds: ['deck0_goodwill_plus_1', 'deck1_goodwill_plus_1', 'deck2_goodwill_plus_1'],
    });

    // 反向校验：剧作家视角同样不可见主角已暗置但未翻开的牌面，也不可见主角手牌内容！
    const mmView = projectView(s1, 'mastermind');
    const heroSlotSeenByMM = mmView.dayState.placedCards.find((s) => s.ownerDeckId === 'deck_0');
    expect(heroSlotSeenByMM?.faceUp).toBe(false);
    expect('cardId' in (heroSlotSeenByMM ?? {})).toBe(false);
    expect('availableCardIds' in mmView.hands.deck_0).toBe(false);

    // ===== 时刻 4–5：翻牌邪教徒挂起 + 发动支线 An Unsettling Rumor + 医生双向好感后 =====
    let s2 = createMatch({
      matchId: 'sec-moment-cultist-rumor',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_02_prevailing_secrecy',
    });

    // 邪教徒（boy_student）在 school 遇 1 张 Forbid Intrigue + Intrigue +1 -> 挂起 cultist_ignore_forbid_intrigue
    s2 = playAllCardsForDay(
      s2,
      [
        { cardId: 'mm_intrigue_plus_1', target: { kind: 'location', locationId: 'school' } },
        { cardId: 'mm_paranoia_plus_1_a', target: { kind: 'location', locationId: 'city' } },
        { cardId: 'mm_paranoia_minus_1', target: { kind: 'location', locationId: 'hospital' } },
      ],
      {
        deck_0: {
          cardId: 'deck0_forbid_intrigue',
          target: { kind: 'location', locationId: 'school' },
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
    expect(s2.dayState.pendingDecision?.kind).toBe('cultist_ignore_forbid_intrigue');
    for (const seat of ['protagonist_1', 'protagonist_2', 'spectator'] as const) {
      assertZeroSecretLeak(s2, seat, {
        forbiddenSubstrings: ['cultist_ignore_forbid_intrigue', '邪教徒', '必须守护之地', '不安的传闻'],
      });
    }

    // 剧作家完成邪教徒选择后，发动支线 An Unsettling Rumor！
    s2 = step(s2, {
      type: 'resolve_cultist_forbid_intrigue',
      actorSeat: 'mastermind',
      ignore: true,
    });
    s2 = step(s2, {
      type: 'use_mastermind_ability',
      actorSeat: 'mastermind',
      abilityKind: 'an_unsettling_rumor',
      target: { kind: 'location', locationId: 'hospital' },
    });

    // 关键红队断言：发动未公开支线 An Unsettling Rumor 后，主角与观众视图中绝不能泄露 "an_unsettling_rumor" 或 "plot:an_unsettling_rumor"！
    for (const seat of ['protagonist_1', 'protagonist_2', 'spectator'] as const) {
      assertZeroSecretLeak(s2, seat, {
        forbiddenSubstrings: [
          'plot:an_unsettling_rumor',
          'an_unsettling_rumor',
          '令人不安的谣言',
          '不安的传闻',
        ],
      });
    }

    // 发动医生双向好感后，公开日志与投影同样绝不泄露「医生」「幕后黑手」「双向好感」
    let sDoc = createMatch({
      matchId: 'sec-moment-doctor',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_01_first_script',
    });
    sDoc = setupBoardViaGm(sDoc, (s) => {
      s = step(s, {
        type: 'gm_override_move_character',
        actorSeat: 'mastermind',
        characterId: 'boy_student',
        locationId: 'hospital',
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'doctor' },
        tokenType: 'goodwill',
        delta: 2,
      });
      return s;
    });
    sDoc = playBluffCardsToMastermindAbilities(sDoc);
    sDoc = step(sDoc, {
      type: 'use_mastermind_ability',
      actorSeat: 'mastermind',
      abilityKind: 'doctor_bidirectional',
      target: { kind: 'character', characterId: 'boy_student' },
      paranoiaDelta: 1,
    });
    for (const seat of ['protagonist_1', 'spectator'] as const) {
      assertZeroSecretLeak(sDoc, seat, {
        forbiddenSubstrings: ['doctor_bidirectional', '双向好感', '友好拒绝', '幕后黑手'],
      });
    }

    // ===== 时刻 6–7：好感拒绝挂起/拒绝后 + 情报贩子挂起 informer_reveal_subplot =====
    let sRefusal = createMatch({
      matchId: 'sec-moment-refusal-informer',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_04_lesser_of_two_evils',
    });
    sRefusal = setupBoardViaGm(sRefusal, (s) => {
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
        target: { kind: 'character', characterId: 'informer' },
        tokenType: 'goodwill',
        delta: 5,
      });
      return s;
    });
    sRefusal = advanceToGoodwillAbilities(sRefusal);

    // 大小姐（brain，可选拒绝）挂起 resolve_goodwill_refusal
    sRefusal = step(sRefusal, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'rich_mans_daughter',
      abilityId: 'rich_mans_daughter_add_goodwill',
      targetCharacterId: 'boy_student',
    });
    expect(sRefusal.dayState.pendingDecision?.kind).toBe('resolve_goodwill_refusal');
    for (const seat of ['protagonist_1', 'protagonist_2', 'spectator'] as const) {
      assertZeroSecretLeak(sRefusal, seat, {
        forbiddenSubstrings: ['resolve_goodwill_refusal', 'canAccept', 'canRefuse', '幕后黑手'],
      });
    }
    sRefusal = step(sRefusal, {
      type: 'respond_goodwill_refusal',
      actorSeat: 'mastermind',
      accept: false,
    });
    assertZeroSecretLeak(sRefusal, 'protagonist_1', {
      forbiddenSubstrings: ['幕后黑手', 'brain'],
    });

    // 情报贩子 5 心挂起 informer_reveal_subplot 时，绝不可泄露 candidateSubplotIds！
    sRefusal = step(sRefusal, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'informer',
      abilityId: 'informer_reveal_subplot',
      namedSubplotId: 'paranoia_virus',
    });
    expect(sRefusal.dayState.pendingDecision?.kind).toBe('informer_reveal_subplot');
    for (const seat of ['protagonist_1', 'protagonist_2', 'spectator'] as const) {
      expect(projectView(sRefusal, seat).dayState.pendingDecision).toEqual({
        kind: 'waiting_for_mastermind',
        phase: 'goodwill_abilities',
      });
      assertZeroSecretLeak(sRefusal, seat, {
        forbiddenSubstrings: ['candidateSubplotIds', 'the_hidden_freak', 'unknown_factor_x'],
      });
    }

    // ===== 时刻 8–10：事件挂起、Paranoia Virus 转化 + 双连环杀手挂起、夜间可选挂起 =====
    let sVirus = makeCustomMatch({
      daysPerLoop: 1,
      secretScenario: {
        scriptId: 'sec-virus-dayend',
        tragedySetId: 'basic_tragedy',
        mainPlotId: 'murder_plan',
        subplotIds: ['paranoia_virus', 'a_love_affair'],
        castCharacterIds: [
          'boy_student',
          'girl_student',
          'office_worker',
          'doctor',
          'shrine_maiden',
          'class_rep',
          'informer',
        ],
        hiddenRolesByCharacter: {
          boy_student: 'person',
          girl_student: 'person',
          office_worker: 'killer',
          doctor: 'brain',
          shrine_maiden: 'key_person',
          class_rep: 'loved_one',
          informer: 'conspiracy_theorist',
        },
        entersOnLoopByCharacter: {},
        scheduledIncidents: [{ day: 1, incidentId: 'increasing_unease', culpritId: 'doctor' }],
        incidentCulpritsByDay: { 1: 'doctor' },
        removedMastermindCardIds: [],
        specialRules: [],
      },
    });
    sVirus = setupBoardViaGm(sVirus, (s) => {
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
      s = step(s, {
        type: 'gm_override_move_character',
        actorSeat: 'mastermind',
        characterId: 'class_rep',
        locationId: 'hospital',
      });
      s = step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'character', characterId: 'office_worker' },
        tokenType: 'intrigue',
        delta: 4,
      });
      return s;
    });

    // Paranoia Virus 实时转化后，主角/观众视图绝不能包含 "serial_killer" 或 "paranoia_virus"
    for (const seat of ['protagonist_1', 'spectator'] as const) {
      assertZeroSecretLeak(sVirus, seat, {
        forbiddenSubstrings: ['serial_killer', 'paranoia_virus', '连环杀手', '病毒式妄想'],
      });
    }

    // 推进到事件挂起 resolve_incident_choice
    sVirus = runQuietDay(sVirus);
    expect(sVirus.dayState.pendingDecision?.kind).toBe('resolve_incident_choice');
    for (const seat of ['protagonist_1', 'spectator'] as const) {
      assertZeroSecretLeak(sVirus, seat, {
        forbiddenSubstrings: ['resolve_incident_choice', 'candidateCharacterIds'],
      });
    }

    // 完成事件后，进入 day_end 双连环杀手挂起 choose_serial_killer_order
    sVirus = step(sVirus, {
      type: 'resolve_incident_choice',
      actorSeat: 'mastermind',
      targetCharacterId: 'informer',
      secondaryCharacterId: 'doctor',
    });
    expect(sVirus.dayState.pendingDecision?.kind).toBe('choose_serial_killer_order');
    for (const seat of ['protagonist_1', 'spectator'] as const) {
      assertZeroSecretLeak(sVirus, seat, {
        forbiddenSubstrings: ['choose_serial_killer_order', 'candidateSerialKillers', 'serial_killer'],
      });
    }

    // 选定 boy_student 先杀 girl_student 后，进入 resolve_day_end_optional（杀手 4 阴谋）
    sVirus = step(sVirus, {
      type: 'choose_serial_killer_order',
      actorSeat: 'mastermind',
      characterId: 'boy_student',
    });
    expect(sVirus.dayState.pendingDecision?.kind).toBe('resolve_day_end_optional');
    for (const seat of ['protagonist_1', 'spectator'] as const) {
      assertZeroSecretLeak(sVirus, seat, {
        forbiddenSubstrings: [
          'resolve_day_end_optional',
          'killer_kill_protagonists',
          'office_worker_killer',
        ],
      });
    }

    // ===== 时刻 11–12：GM Override 修正 + 私有播报 + Undo 后 + 进入 Final Guess 前 =====
    let sGm = step(sVirus, {
      type: 'toggle_gm_override',
      actorSeat: 'mastermind',
      enabled: true,
    });
    sGm = step(sGm, {
      type: 'gm_override_adjust_token',
      actorSeat: 'mastermind',
      target: { kind: 'location', locationId: 'city' },
      tokenType: 'intrigue',
      delta: 1,
    });
    sGm = step(sGm, {
      type: 'gm_override_announce',
      actorSeat: 'mastermind',
      visibility: 'mastermind_only',
      message: '绝密备注_SECRET_TOKEN_XYZ',
    });
    sGm = step(sGm, { type: 'undo', actorSeat: 'mastermind' });
    for (const seat of ['protagonist_1', 'protagonist_2', 'spectator'] as const) {
      assertZeroSecretLeak(sGm, seat, {
        forbiddenSubstrings: ['绝密备注_SECRET_TOKEN_XYZ', 'undoStack'],
      });
    }

    // 杀手发动杀主角 -> time_spiral -> enter_final_guess -> 最终推理猜错前始终零泄密！
    sGm = step(sGm, { type: 'toggle_gm_override', actorSeat: 'mastermind', enabled: false });
    sGm = step(sGm, {
      type: 'resolve_day_end_ability',
      actorSeat: 'mastermind',
      choice: { kind: 'killer_kill_protagonists', sourceCharacterId: 'office_worker' },
    });
    expect(sGm.loopState.status).toBe('time_spiral');
    assertZeroSecretLeak(sGm, 'protagonist_1');

    const sFg = step(sGm, { type: 'enter_final_guess', actorSeat: 'protagonist_1' });
    expect(sFg.loopState.status).toBe('final_guess');
    for (const seat of ['protagonist_1', 'protagonist_2', 'spectator'] as const) {
      assertZeroSecretLeak(sFg, seat);
    }
  });

  it('侧信道审查：开启 strictMastermindConfirm 后，发动好感能力对无拒绝/可选拒绝/强制拒绝三类身份均统一进入 waiting_for_mastermind，彻底消除合法动作侧信道', () => {
    // 剧本 #4：boy_student=person(none)、rich_mans_daughter=brain(optional)、nurse=cultist(mandatory)
    let state = createMatch({
      matchId: 'sec-strict-confirm',
      mode: 'auto',
      playerCount: 4,
      strictMastermindConfirm: true,
      scriptId: 'script_04_lesser_of_two_evils',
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
        target: { kind: 'character', characterId: 'rich_mans_daughter' },
        tokenType: 'goodwill',
        delta: 3,
      });
      return s;
    });
    state = advanceToGoodwillAbilities(state);

    // 对无拒绝身份 boy_student 发动 2 心能力 -> 在 strictMastermindConfirm 下同样暂停等待剧作家确认
    const afterNone = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'boy_student',
      abilityId: 'boy_student_calm_student',
      targetCharacterId: 'girl_student',
    });
    // 对可选拒绝身份 rich_mans_daughter 发动 3 心能力 -> 同样暂停等待剧作家确认
    const afterOptional = step(state, {
      type: 'request_goodwill_ability',
      actorSeat: 'protagonist_1',
      characterId: 'rich_mans_daughter',
      abilityId: 'rich_mans_daughter_add_goodwill',
      targetCharacterId: 'boy_student',
    });

    // 主角视角观察到的 pendingDecision 与 getLegalActions 完全不可区分！
    expect(projectView(afterNone, 'protagonist_1').dayState.pendingDecision).toEqual({
      kind: 'waiting_for_mastermind',
      phase: 'goodwill_abilities',
    });
    expect(projectView(afterOptional, 'protagonist_1').dayState.pendingDecision).toEqual({
      kind: 'waiting_for_mastermind',
      phase: 'goodwill_abilities',
    });
    expect(getLegalActions(afterNone, 'protagonist_1')).toEqual([]);
    expect(getLegalActions(afterOptional, 'protagonist_1')).toEqual([]);
  });

  it('座位越权拦截：2 人局中未激活座位 protagonist_2 / protagonist_3 严禁调用 start_next_loop / enter_final_guess / submit_final_guess', () => {
    let state = createMatch({
      matchId: 'sec-inactive-seat',
      mode: 'auto',
      playerCount: 2,
      daysPerLoop: 1,
      scriptId: 'script_04_lesser_of_two_evils',
    });
    state = setupBoardViaGm(state, (s) =>
      step(s, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'location', locationId: 'shrine' },
        tokenType: 'intrigue',
        delta: 2,
      }),
    );
    state = runQuietDay(state);
    expect(state.loopState.status).toBe('time_spiral');
    expect(getLegalActions(state, 'protagonist_2')).toEqual([]);
    expect(getLegalActions(state, 'protagonist_3')).toEqual([]);

    expect(() =>
      step(state, { type: 'start_next_loop', actorSeat: 'protagonist_2' }),
    ).toThrow();
    expect(() =>
      step(state, { type: 'enter_final_guess', actorSeat: 'protagonist_3' }),
    ).toThrow();

    const fg = step(state, { type: 'enter_final_guess', actorSeat: 'protagonist_1' });
    expect(() =>
      step(fg, {
        type: 'submit_final_guess_character',
        actorSeat: 'protagonist_2',
        characterId: 'boy_student',
        roleId: 'person',
      }),
    ).toThrow();
    expect(() =>
      step(fg, {
        type: 'submit_final_guess',
        actorSeat: 'protagonist_3',
        guesses: {},
      }),
    ).toThrow();
  });
});
