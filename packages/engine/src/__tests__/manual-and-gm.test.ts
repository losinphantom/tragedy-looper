import { describe, expect, it } from 'vitest';
import { createMatch, getLegalActions, projectView, reduce } from '../index.js';
import { charOf, getSeatDeckCount, step } from './helpers.js';

describe('Manual 轻量人工主持模式全流程与多层撤销', () => {
  it('支持自由盖牌/翻牌/收牌耗尽/拖拽挪人/调指示物/生死/标记/切阶段含3人局交接/公开信息/宣告轮回胜负与撤销', () => {
    let state = createMatch({
      matchId: 'manual-full',
      mode: 'manual',
      playerCount: 3,
      scriptId: 'script_01_first_script',
    });

    expect(state.dayState.phase).toBe('day_start');
    expect(getLegalActions(state, 'mastermind')).toEqual(
      expect.arrayContaining([
        'place_card',
        'manual_move_character',
        'manual_adjust_token',
        'manual_set_character_alive',
        'manual_set_character_marker',
        'manual_set_phase',
        'manual_set_incident_outcome',
        'manual_reveal_info',
        'manual_end_loop',
        'manual_log',
      ]),
    );
    expect(getLegalActions(state, 'protagonist_1')).toContain('place_card');

    // 1. 双方自由暗置牌，翻牌前严格互相保密
    state = step(state, {
      type: 'place_card',
      actorSeat: 'mastermind',
      deckId: 'mastermind',
      cardId: 'mm_intrigue_plus_2',
      target: { kind: 'location', locationId: 'hospital' },
    });
    state = step(state, {
      type: 'place_card',
      actorSeat: 'protagonist_1',
      deckId: 'deck_0',
      cardId: 'deck0_goodwill_plus_2',
      target: { kind: 'character', characterId: 'girl_student' },
    });

    const p1BeforeReveal = projectView(state, 'protagonist_1');
    const mmSlotSeenByP1 = p1BeforeReveal.dayState.placedCards.find(
      (s) => s.ownerDeckId === 'mastermind',
    );
    expect(mmSlotSeenByP1?.faceUp).toBe(false);
    expect(mmSlotSeenByP1?.cardId).toBeUndefined();

    // 2. 统一翻牌与收牌（带 exhaustOncePerLoop: true）
    state = step(state, { type: 'manual_reveal_cards', actorSeat: 'mastermind' });
    expect(state.dayState.placedCards.every((s) => s.faceUp)).toBe(true);
    state = step(state, {
      type: 'manual_clear_cards',
      actorSeat: 'mastermind',
      exhaustOncePerLoop: true,
    });
    expect(state.dayState.placedCards).toHaveLength(0);
    expect(state.loopState.exhaustedCardIds).toEqual(
      expect.arrayContaining(['mm_intrigue_plus_2', 'deck0_goodwill_plus_2']),
    );

    // 3. 手工移动、调指示物（地点与角色）、设生死、设标记
    state = step(state, {
      type: 'manual_move_character',
      actorSeat: 'mastermind',
      characterId: 'office_worker',
      locationId: 'school', // 人工模式允许剧作家自由拖拽
    });
    expect(charOf(state, 'office_worker').location).toBe('school');

    state = step(state, {
      type: 'manual_adjust_token',
      actorSeat: 'mastermind',
      target: { kind: 'location', locationId: 'hospital' },
      tokenType: 'intrigue',
      delta: 2,
    });
    expect(state.dayState.locationIntrigue.hospital).toBe(2);

    // 地点不允许调 paranoia
    expect(() =>
      reduce(state, {
        type: 'manual_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'location', locationId: 'hospital' },
        tokenType: 'paranoia',
        delta: 1,
      }),
    ).toThrow(/仅支持调整阴谋/);

    state = step(state, {
      type: 'manual_adjust_token',
      actorSeat: 'mastermind',
      target: { kind: 'character', characterId: 'girl_student' },
      tokenType: 'paranoia',
      delta: 3,
    });
    expect(charOf(state, 'girl_student').paranoia).toBe(3);

    state = step(state, {
      type: 'manual_set_character_alive',
      actorSeat: 'mastermind',
      characterId: 'boy_student',
      alive: false,
    });
    expect(charOf(state, 'boy_student').alive).toBe(false);

    state = step(state, {
      type: 'manual_set_character_marker',
      actorSeat: 'mastermind',
      characterId: 'girl_student',
      extraGuardMarker: true,
      forbiddenLocationsRevoked: true,
      incidentSuppressedThisLoop: true,
    });
    expect(charOf(state, 'girl_student').extraGuardMarker).toBe(true);
    expect(charOf(state, 'girl_student').forbiddenLocationsRevoked).toBe(true);
    expect(charOf(state, 'girl_student').incidentSuppressedThisLoop).toBe(true);

    // 4. 切阶段 + 3 人局切换领袖同步移交牌组
    state = step(state, {
      type: 'manual_set_phase',
      actorSeat: 'mastermind',
      phase: 'day_end',
      day: 2,
      leaderSeat: 'protagonist_2',
      transferDeckId: 'deck_1',
    });
    expect(state.dayState.currentDay).toBe(2);
    expect(state.dayState.phase).toBe('day_end');
    expect(state.dayState.leaderSeat).toBe('protagonist_2');
    expect(getSeatDeckCount(state, 'protagonist_2')).toBe(2);

    // 5. 记事件三态 & 公开机密信息 & 私有日志
    state = step(state, {
      type: 'manual_set_incident_outcome',
      actorSeat: 'mastermind',
      day: 2,
      outcome: 'occurred_no_effect',
    });
    expect(state.dayState.incidentRecords[2]?.outcome).toBe('occurred_no_effect');

    state = step(state, {
      type: 'manual_reveal_info',
      actorSeat: 'mastermind',
      revealRole: { characterId: 'shrine_maiden', roleId: 'serial_killer' },
      revealSubplotId: 'shadow_of_the_ripper',
      revealIncidentCulprit: { day: 2, culpritId: 'office_worker' },
    });
    expect(state.loopState.revealedRoles.shrine_maiden).toBe('serial_killer');
    expect(state.loopState.revealedSubplots).toContain('shadow_of_the_ripper');
    expect(state.loopState.revealedIncidentCulprits[2]).toBe('office_worker');

    state = step(state, {
      type: 'manual_log',
      actorSeat: 'mastermind',
      visibility: 'mastermind_only',
      message: '私有备忘：主角尚未怀疑医生',
    });
    expect(
      projectView(state, 'protagonist_1').auditLog.some((e) => e.message.includes('私有备忘')),
    ).toBe(false);

    // 6. 多步撤销：先撤销 manual_reveal_info，再撤销 manual_set_incident_outcome
    const undoDepthBefore = state.undoStack.length;
    state = step(state, { type: 'undo', actorSeat: 'mastermind' });
    expect(state.undoStack.length).toBe(undoDepthBefore - 1);
    expect(state.loopState.revealedRoles.shrine_maiden).toBeUndefined();
    expect(state.dayState.incidentRecords[2]?.outcome).toBe('occurred_no_effect');

    state = step(state, { type: 'undo', actorSeat: 'mastermind' });
    expect(state.dayState.incidentRecords[2]).toBeUndefined();

    // 7. 宣告本轮回失败 -> time_spiral -> 剧作家手动开第 2 轮
    state = step(state, {
      type: 'manual_end_loop',
      actorSeat: 'mastermind',
      outcome: 'rule_loss',
    });
    expect(state.loopState.status).toBe('time_spiral');
    state = step(state, { type: 'start_next_loop', actorSeat: 'mastermind' });
    expect(state.loopState.currentLoop).toBe(2);
    expect(state.loopState.status).toBe('playing');

    // 8. 非剧作家严禁执行任何人工主持动作
    expect(() =>
      reduce(state, {
        type: 'manual_move_character',
        actorSeat: 'protagonist_1',
        characterId: 'boy_student',
        locationId: 'hospital',
      }),
    ).toThrow(/仅剧作家/);
  });

  it('Manual 模式撤回暗置牌后再放牌也不得产生重复 slotId', () => {
    let state = createMatch({
      matchId: 'manual-slotid',
      mode: 'manual',
      playerCount: 4,
      scriptId: 'script_01_first_script',
    });

    state = step(state, {
      type: 'place_card',
      actorSeat: 'mastermind',
      deckId: 'mastermind',
      cardId: 'mm_paranoia_plus_1_a',
      target: { kind: 'location', locationId: 'hospital' },
    });
    const s1 = state.dayState.placedCards[0]!.slotId;
    state = step(state, {
      type: 'place_card',
      actorSeat: 'mastermind',
      deckId: 'mastermind',
      cardId: 'mm_paranoia_plus_1_b',
      target: { kind: 'location', locationId: 'shrine' },
    });
    const s2 = state.dayState.placedCards[1]!.slotId;

    state = step(state, { type: 'unplace_card', actorSeat: 'mastermind', slotId: s1 });
    state = step(state, {
      type: 'place_card',
      actorSeat: 'mastermind',
      deckId: 'mastermind',
      cardId: 'mm_paranoia_minus_1',
      target: { kind: 'location', locationId: 'city' },
    });

    const ids = state.dayState.placedCards.map((s) => s.slotId);
    expect(new Set(ids).size).toBe(2);
    expect(ids[1]).not.toBe(s2);
  });
});

describe('Auto 模式 GM Override + 强制审计日志 + 安全撤销', () => {
  it('未开启 GM Override 严禁修正；开启后每步强制写 gm_override 日志且可精确撤销；非剧作家无权操作', () => {
    let state = createMatch({
      matchId: 'gm-override-full',
      mode: 'auto',
      playerCount: 4,
      scriptId: 'script_01_first_script',
    });

    // 非剧作家不可开关 GM Override
    expect(() =>
      reduce(state, {
        type: 'toggle_gm_override',
        actorSeat: 'protagonist_1',
        enabled: true,
      }),
    ).toThrow(/仅剧作家/);

    // 未开启时禁止执行修正与撤销
    expect(() =>
      reduce(state, {
        type: 'gm_override_move_character',
        actorSeat: 'mastermind',
        characterId: 'boy_student',
        locationId: 'hospital',
      }),
    ).toThrow(/请先开启 GM 手动修正模式/);

    // 开启 GM Override
    const toggled = reduce(state, {
      type: 'toggle_gm_override',
      actorSeat: 'mastermind',
      enabled: true,
    });
    state = toggled.nextState;
    expect(toggled.events[0]?.kind).toBe('gm_override');
    expect(toggled.events[0]?.visibility).toBe('public');
    expect(getLegalActions(state, 'mastermind')).toEqual(
      expect.arrayContaining([
        'gm_override_move_character',
        'gm_override_adjust_token',
        'gm_override_set_character_alive',
        'gm_override_set_marker',
        'gm_override_announce',
      ]),
    );

    // 依次执行 4 类盘面修正 + 1 条私有修正播报
    state = step(state, {
      type: 'gm_override_move_character',
      actorSeat: 'mastermind',
      characterId: 'boy_student',
      locationId: 'hospital',
      reason: '口头裁定补移',
    });
    state = step(state, {
      type: 'gm_override_adjust_token',
      actorSeat: 'mastermind',
      target: { kind: 'character', characterId: 'boy_student' },
      tokenType: 'paranoia',
      delta: 2,
      reason: '补发不安',
    });
    state = step(state, {
      type: 'gm_override_set_character_alive',
      actorSeat: 'mastermind',
      characterId: 'boy_student',
      alive: false,
    });
    state = step(state, {
      type: 'gm_override_set_marker',
      actorSeat: 'mastermind',
      characterId: 'girl_student',
      extraGuardMarker: true,
    });
    state = step(state, {
      type: 'gm_override_announce',
      actorSeat: 'mastermind',
      visibility: 'mastermind_only',
      message: '私有修正备注：仅剧作家可见',
    });

    expect(charOf(state, 'boy_student').location).toBe('hospital');
    expect(charOf(state, 'boy_student').paranoia).toBe(2);
    expect(charOf(state, 'boy_student').alive).toBe(false);
    expect(charOf(state, 'girl_student').extraGuardMarker).toBe(true);
    expect(state.undoStack).toHaveLength(4);
    expect(projectView(state, 'mastermind').canUndo).toBe(true);
    expect(projectView(state, 'protagonist_1').canUndo).toBe(false);

    // 非剧作家严禁撤销
    expect(() => reduce(state, { type: 'undo', actorSeat: 'protagonist_1' })).toThrow(/仅剧作家/);

    // 连续撤销 4 步完全恢复初始盘面，且审计日志保持只增不删（全程可追溯）
    const logCountBeforeUndo = state.auditLog.length;
    state = step(state, { type: 'undo', actorSeat: 'mastermind' });
    expect(charOf(state, 'girl_student').extraGuardMarker).toBe(false);
    state = step(state, { type: 'undo', actorSeat: 'mastermind' });
    expect(charOf(state, 'boy_student').alive).toBe(true);
    state = step(state, { type: 'undo', actorSeat: 'mastermind' });
    expect(charOf(state, 'boy_student').paranoia).toBe(0);
    state = step(state, { type: 'undo', actorSeat: 'mastermind' });
    expect(charOf(state, 'boy_student').location).toBe('school');
    expect(state.undoStack).toHaveLength(0);
    expect(state.auditLog.length).toBe(logCountBeforeUndo + 4);

    // 关闭 GM Override 后再次尝试修正或撤销必须报错
    state = step(state, { type: 'toggle_gm_override', actorSeat: 'mastermind', enabled: false });
    expect(() =>
      reduce(state, {
        type: 'gm_override_adjust_token',
        actorSeat: 'mastermind',
        target: { kind: 'location', locationId: 'hospital' },
        tokenType: 'intrigue',
        delta: 1,
      }),
    ).toThrow(/请先开启 GM 手动修正模式/);
  });
});
