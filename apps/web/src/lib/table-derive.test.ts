/**
 * 视图派生单测：用真实引擎生成服务端同款视角裁剪快照作为夹具（引擎仅在测试中使用，
 * 不会进入前端生产包）。
 */
import { createMatch, projectView, reduce, type EngineMatchState } from '@tragedy-looper/engine';
import type { RoomStateMessage } from '@tragedy-looper/protocol';
import { describe, expect, it } from 'vitest';
import {
  checkCardTarget, deckHand, goodwillParams, groupAuditLog, incidentSchedule, lobbyBlockers, mastermindAbilityOptions,
  ownedDecks, placeableDecks, spoilerTerms, turnStatus,
} from './table-derive';
import type { MatchView } from './types';

function match(playerCount: 2 | 3 | 4 = 2): EngineMatchState {
  return createMatch({ matchId: 'ABC123', mode: 'auto', playerCount, scriptId: 'script_01_first_script' });
}

const view = (state: EngineMatchState, seat: Parameters<typeof projectView>[1]) => projectView(state, seat) as MatchView;

describe('牌组归属与可出牌判定', () => {
  it('2 人局唯一主角持有 3 副牌组，剧作家仅持剧作家牌组', () => {
    const state = match(2);
    expect(ownedDecks(view(state, 'protagonist_1'))).toEqual(['deck_0', 'deck_1', 'deck_2']);
    expect(ownedDecks(view(state, 'mastermind'))).toEqual(['mastermind']);
    expect(placeableDecks(view(state, 'mastermind'))).toEqual(['mastermind']);
    expect(placeableDecks(view(state, 'protagonist_1'))).toEqual([]);
  });

  it('3 人局领袖持 2 副、另一主角持 1 副', () => {
    const state = match(3);
    expect(ownedDecks(view(state, 'protagonist_1'))).toEqual(['deck_0', 'deck_1']);
    expect(ownedDecks(view(state, 'protagonist_2'))).toEqual(['deck_2']);
  });

  it('剧作家同一目标至多 1 张；主角盖牌阶段已出牌组不可再出', () => {
    let state = match(2);
    state = reduce(state, { type: 'place_card', actorSeat: 'mastermind', deckId: 'mastermind', cardId: 'mm_paranoia_plus_1_a', target: { kind: 'character', characterId: 'boy_student' } }).nextState;
    const mm = view(state, 'mastermind');
    expect(checkCardTarget(mm, 'mastermind', 'mm_intrigue_plus_1', { kind: 'character', characterId: 'boy_student' }).legal).toBe(false);
    expect(checkCardTarget(mm, 'mastermind', 'mm_intrigue_plus_1', { kind: 'location', locationId: 'school' })).toEqual({ legal: true, bluff: false });
    expect(checkCardTarget(mm, 'mastermind', 'mm_paranoia_plus_1_b', { kind: 'location', locationId: 'school' })).toEqual({ legal: true, bluff: true });
    expect(deckHand(mm, 'mastermind').find((card) => card.cardId === 'mm_paranoia_plus_1_a')?.status).toBe('placed');

    state = reduce(state, { type: 'place_card', actorSeat: 'mastermind', deckId: 'mastermind', cardId: 'mm_intrigue_plus_1', target: { kind: 'location', locationId: 'school' } }).nextState;
    state = reduce(state, { type: 'place_card', actorSeat: 'mastermind', deckId: 'mastermind', cardId: 'mm_move_diagonal', target: { kind: 'character', characterId: 'doctor' } }).nextState;
    let hero = view(state, 'protagonist_1');
    expect(hero.dayState.phase).toBe('protagonists_play');
    expect(placeableDecks(hero)).toEqual(['deck_0', 'deck_1', 'deck_2']);
    // 主角可与剧作家牌叠放
    expect(checkCardTarget(hero, 'deck_0', 'deck0_paranoia_minus_1', { kind: 'character', characterId: 'boy_student' }).legal).toBe(true);
    state = reduce(state, { type: 'place_card', actorSeat: 'protagonist_1', deckId: 'deck_0', cardId: 'deck0_paranoia_minus_1', target: { kind: 'character', characterId: 'boy_student' } }).nextState;
    hero = view(state, 'protagonist_1');
    expect(placeableDecks(hero)).toEqual(['deck_1', 'deck_2']);
    // 不可与其他主角牌组叠放
    expect(checkCardTarget(hero, 'deck_1', 'deck1_goodwill_plus_1', { kind: 'character', characterId: 'boy_student' }).legal).toBe(false);
    expect(turnStatus(hero)).toMatchObject({ mine: true });
  });
});

describe('事件日程与中立播报', () => {
  it('主角视角不含凶手，剧作家视角含凶手', () => {
    const state = match(2);
    const heroRows = incidentSchedule(view(state, 'protagonist_1'));
    expect(heroRows.map((row) => row.day)).toEqual([2, 3]);
    expect(heroRows.every((row) => row.culpritId === undefined)).toBe(true);
    expect(incidentSchedule(view(state, 'mastermind')).every((row) => row.culpritId !== undefined)).toBe(true);
  });

  it('剧作家盖牌阶段对主角只显示进度，不显示具体牌面', () => {
    const state = match(2);
    const hero = view(state, 'protagonist_1');
    expect(turnStatus(hero)).toEqual({ actor: 'mastermind', text: '剧作家暗置行动牌（0 / 3）', mine: false });
    expect(turnStatus(view(state, 'mastermind')).mine).toBe(true);
  });

  it('中立等待占位不泄露待决类型', () => {
    const hero = view(match(2), 'protagonist_1');
    const waiting: MatchView = { ...hero, dayState: { ...hero.dayState, pendingDecision: { kind: 'waiting_for_mastermind', phase: 'incidents' } } };
    expect(turnStatus(waiting).text).toBe('等待剧作家处理当前阶段');
  });
});

describe('剧作家能力与好感能力', () => {
  it('能力候选仅在剧作家视角可计算', () => {
    const state = match(2);
    expect(mastermindAbilityOptions(view(state, 'protagonist_1'))).toEqual([]);
    const options = mastermindAbilityOptions(view(state, 'mastermind'));
    expect(options.every((option) => option.label.length > 0)).toBe(true);
  });

  it('好感能力参数规格按效果码映射', () => {
    expect(goodwillParams('adjust_paranoia_other_character_same_location')).toEqual(['character', 'paranoia_delta']);
    expect(goodwillParams('reveal_other_active_subplot')).toEqual(['subplot']);
    expect(goodwillParams('reveal_self_role')).toEqual([]);
    expect(goodwillParams('kill_other_character_same_location')).toEqual(['character']);
  });
});

describe('大厅、日志与防剧透', () => {
  it('列出缺席与未准备的座位', () => {
    const room: RoomStateMessage = {
      type: 'room_state', roomId: 'ABC123', started: false, tableTalkAllowed: false,
      config: { mode: 'auto', playerCount: 3, tableTalk: 'open', scriptId: 'script_01_first_script', strictMastermindConfirm: true },
      members: [
        { memberId: 'm1', displayName: '甲', seat: 'mastermind', isHost: true, online: true, ready: true },
        { memberId: 'm2', displayName: '乙', seat: 'protagonist_1', isHost: false, online: true, ready: false },
      ],
    };
    expect(lobbyBlockers(room)).toEqual(['主角 一（乙）未准备', '主角 二席空缺']);
  });

  it('日志按轮回、天数倒序分组', () => {
    const groups = groupAuditLog([
      { seq: 1, loop: 1, day: 1, phase: 'day_start', visibility: 'public', kind: 'system', message: 'a' },
      { seq: 2, loop: 1, day: 2, phase: 'day_start', visibility: 'public', kind: 'system', message: 'b' },
      { seq: 3, loop: 2, day: 1, phase: 'day_start', visibility: 'public', kind: 'loop', message: 'c' },
      { seq: 4, loop: 1, day: 2, phase: 'incidents', visibility: 'public', kind: 'incident', message: 'd' },
    ]);
    expect(groups.map((g) => g.loop)).toEqual([2, 1]);
    expect(groups[1]?.days.map((d) => d.day)).toEqual([2, 1]);
    expect(groups[1]?.days[0]?.entries.map((e) => e.seq)).toEqual([4, 2]);
  });

  it('R-10：公开播报出现身份 / 剧情 / 来源词时告警', () => {
    expect(spoilerTerms('巫女增加了 1 点阴谋。', ['killer', 'brain'], ['murder_plan'])).toEqual([]);
    expect(spoilerTerms('杀手让男学生死亡了', ['killer', 'person'], [])).toEqual(['杀手']);
    expect(spoilerTerms('因为杀人计划，犯人是医生', [], ['murder_plan'])).toEqual(expect.arrayContaining(['杀人计划', '犯人', '因为']));
  });
});
