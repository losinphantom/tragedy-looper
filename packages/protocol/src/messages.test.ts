import { describe, expect, it } from 'vitest';
import {
  PROTOCOL_VERSION, parseClientMessage, parseServerMessage, serializeClientMessage, serializeServerMessage,
  type ClientMessage, type EngineAction, type ProjectedMatchView, type RoomConfig, type ServerMessage, type SharedNotes,
} from './index.js';

const roomId = 'ABC123';
const reconnectToken = 'a'.repeat(43);
const displayName = '剧作家';
const config = {
  mode: 'auto', playerCount: 3, tableTalk: 'open', scriptId: 'script_01_first_script',
  strictMastermindConfirm: true, loopCountOverride: 2,
} satisfies RoomConfig;
const notes: SharedNotes = {
  roleMarks: { girl_student: { person: 'excluded', key_person: 'suspected' } },
  excludedMainPlotIds: ['murder_plan'], excludedSubplotIds: ['shadow_of_the_ripper'], text: '第二轮再检查',
};
const gm = { actorSeat: 'mastermind' } as const;
const hero = { actorSeat: 'protagonist_1' } as const;
const character = { characterId: 'girl_student' } as const;
const target = { kind: 'location', locationId: 'school' } as const;

const actions = [
  { type: 'toggle_gm_override', ...gm, enabled: true },
  { type: 'undo', ...gm },
  { type: 'advance_phase_placeholder', ...gm },
  { type: 'choose_henchman_location', ...gm, locationId: 'hospital' },
  { type: 'place_card', ...hero, deckId: 'deck_0', cardId: 'deck0_move_vertical', target },
  { type: 'unplace_card', ...hero, slotId: 'slot-1' },
  { type: 'resolve_cultist_forbid_intrigue', ...gm, ignore: true },
  { type: 'use_mastermind_ability', ...gm, abilityKind: 'brain', target },
  { type: 'end_mastermind_abilities', ...gm },
  { type: 'request_goodwill_ability', ...hero, ...character, abilityId: 'calm_student', paranoiaDelta: -1 },
  { type: 'respond_goodwill_refusal', ...gm, accept: true },
  { type: 'informer_select_subplot', ...gm, revealedSubplotId: 'circle_of_friends' },
  { type: 'end_goodwill_abilities', ...hero },
  { type: 'resolve_incident_choice', ...gm, targetCharacterId: 'boy_student', tokenType: 'goodwill' },
  { type: 'transfer_deck_to_next_leader', ...hero, deckId: 'deck_0' },
  { type: 'choose_serial_killer_order', ...gm, ...character },
  { type: 'resolve_day_end_ability', ...gm, choice: { kind: 'killer_kill_key_person', sourceCharacterId: 'doctor' } },
  { type: 'resolve_day_end_ability', ...gm, choice: 'skip' },
  { type: 'start_next_loop', ...hero },
  { type: 'enter_final_guess', ...hero },
  { type: 'submit_final_guess_character', ...hero, ...character, roleId: 'person' },
  { type: 'submit_final_guess', ...hero, guesses: { boy_student: 'killer' } },
  { type: 'manual_reveal_cards', ...gm },
  { type: 'manual_clear_cards', ...gm, exhaustOncePerLoop: false },
  { type: 'manual_move_character', ...gm, ...character, locationId: 'city' },
  { type: 'manual_adjust_token', ...gm, target, tokenType: 'intrigue', delta: -2 },
  { type: 'manual_set_character_alive', ...gm, ...character, alive: false },
  { type: 'manual_set_character_marker', ...gm, ...character, extraGuardMarker: true },
  { type: 'manual_set_phase', ...gm, phase: 'day_end', day: 2 },
  { type: 'manual_set_incident_outcome', ...gm, day: 2, outcome: 'not_triggered' },
  { type: 'manual_reveal_info', ...gm, revealIncidentCulprit: { day: 2, culpritId: 'doctor' } },
  { type: 'manual_end_loop', ...gm, outcome: 'rule_loss' },
  { type: 'manual_log', ...gm, visibility: 'mastermind_only', message: '私有' },
  { type: 'gm_override_move_character', ...gm, ...character, locationId: 'shrine', reason: '更正' },
  { type: 'gm_override_adjust_token', ...gm, target, tokenType: 'intrigue', delta: 1 },
  { type: 'gm_override_set_character_alive', ...gm, ...character, alive: true },
  { type: 'gm_override_set_marker', ...gm, ...character, forbiddenLocationsRevoked: true },
  { type: 'gm_override_announce', ...gm, visibility: 'public', message: '修正' },
] satisfies EngineAction[];

const clients = [
  { type: 'ping', clientTimeMs: 0 },
  { type: 'create_room', displayName, ...config },
  { type: 'join_room', roomId, displayName, preferredSeat: 'spectator', reconnectToken },
  { type: 'switch_seat', seat: 'protagonist_2' },
  { type: 'set_ready', ready: false },
  { type: 'start_match' },
  { type: 'dispatch_action', expectedRevision: 0, action: actions[0]! },
  { type: 'update_shared_notes', notes },
  { type: 'request_snapshot' },
  { type: 'leave_room' },
] satisfies ClientMessage[];

const view: ProjectedMatchView = {
  matchId: roomId, viewerSeat: 'spectator', mode: 'auto', playerCount: 3, tableTalk: 'open',
  gmOverrideEnabled: false,
  publicScript: {
    scriptId: config.scriptId, tragedySetId: 'first_steps', allowFinalGuess: false, maxLoops: 2,
    daysPerLoop: 4, castCharacterIds: [], entersOnLoopByCharacter: {}, scheduledIncidents: [],
    removedMastermindCardIds: [], specialRules: [],
  },
  loopState: {
    currentLoop: 1, maxLoops: 2, daysPerLoop: 4, status: 'playing', revealedRoles: {}, revealedSubplots: [],
    revealedIncidentCulprits: {}, exhaustedCardIds: [], usedOncePerLoopAbilities: [],
    previousLoopGoodwillCharacterIds: [], henchmanStartLocationByLoop: {}, loopHistory: [], finalGuessConfirmedRoles: {},
  },
  dayState: {
    currentDay: 1, phase: 'mastermind_play', leaderSeat: 'protagonist_1',
    deckOwnership: { mastermind: 'mastermind', deck_0: 'protagonist_1', deck_1: 'protagonist_1', deck_2: 'protagonist_2' },
    locationIntrigue: { hospital: 0, shrine: 0, city: 0, school: 0 }, characters: {},
    placedCards: [{ slotId: 'slot-1', ownerDeckId: 'mastermind', target, faceUp: false }],
    lastResolvedCards: [], incidentRecords: {},
  },
  hands: {
    mastermind: { deckId: 'mastermind', ownerSeat: 'mastermind', availableCount: 9, exhaustedCardIds: [] },
    deck_0: { deckId: 'deck_0', ownerSeat: 'protagonist_1', availableCount: 8, exhaustedCardIds: [] },
    deck_1: { deckId: 'deck_1', ownerSeat: 'protagonist_1', availableCount: 8, exhaustedCardIds: [] },
    deck_2: { deckId: 'deck_2', ownerSeat: 'protagonist_2', availableCount: 8, exhaustedCardIds: [] },
  },
  auditLog: [], canUndo: false, legalActions: [],
};

const snapshot = {
  type: 'match_snapshot', protocolVersion: PROTOCOL_VERSION, roomId,
  viewerSeat: 'spectator', revision: 0, view, legalActions: [],
} satisfies ServerMessage;

const servers = [
  { type: 'pong', protocolVersion: PROTOCOL_VERSION, serverTimeMs: 5 },
  { type: 'session_welcome', protocolVersion: PROTOCOL_VERSION, roomId, memberId: 'member-1', reconnectToken, seat: 'mastermind', isHost: true },
  { type: 'room_state', roomId, config, members: [{ memberId: 'member-1', seat: 'mastermind', displayName, isHost: true, online: true, ready: false }], started: false, tableTalkAllowed: false },
  snapshot,
  { type: 'shared_notes_updated', roomId, sharedNotes: notes },
  { type: 'error', code: 'TABLE_TALK_LOCKED', message: '当前时机不能共享笔记。' },
] satisfies ServerMessage[];

describe('宿主无关联机协议', () => {
  it.each(clients)('往返校验上行 $type', (message) => {
    expect(parseClientMessage(serializeClientMessage(message))).toEqual(message);
  });

  it.each(actions)('往返校验引擎动作 $type', (action) => {
    const message = { type: 'dispatch_action', action, expectedRevision: 7 } satisfies ClientMessage;
    expect(parseClientMessage(serializeClientMessage(message))).toEqual(message);
  });

  it.each(servers)('往返校验下行 $type', (message) => {
    expect(parseServerMessage(serializeServerMessage(message))).toEqual(message);
  });

  it('默认开启剧作家确认并尊重显式关闭', () => {
    const message = { type: 'create_room', displayName, ...config };
    expect(parseClientMessage(JSON.stringify({ ...message, strictMastermindConfirm: undefined }))).toEqual(message);
    expect(parseClientMessage(JSON.stringify({ ...message, strictMastermindConfirm: false })))
      .toMatchObject({ strictMastermindConfirm: false });
  });

  it('拒绝畸形 JSON、未知字段和越界上行载荷', () => {
    const create = clients[1]!;
    const invalid = [
      null, [], 3, 'ping', { type: 'constructor' }, { type: 'ping', clientTimeMs: -1 },
      { type: 'ping', clientTimeMs: 1.5 }, { type: 'ping', clientTimeMs: Number.MAX_SAFE_INTEGER + 1 },
      { ...create, playerCount: 5 }, { ...create, mode: 'other' }, { ...create, tableTalk: 'other' },
      { ...create, displayName: '   ' }, { ...create, displayName: '我'.repeat(41) },
      { ...create, loopCountOverride: 0 }, { ...create, strictMastermindConfirm: 'false' },
      { ...create, scriptId: 'other' }, { type: 'join_room', roomId, displayName, reconnectToken: 'short' },
      { type: 'join_room', roomId: '../foo', displayName }, { type: 'switch_seat', seat: 'viewer' },
      { type: 'set_ready', ready: 1 }, { type: 'start_match', unexpected: true },
      { type: 'leave_room', roomId }, { type: 'request_snapshot', seat: 'mastermind' },
      { type: 'update_shared_notes', notes: { ...notes, text: '啊'.repeat(4001) } },
      { type: 'update_shared_notes', notes: { ...notes, roleMarks: { boy_student: { person: 'other' } } } },
      { type: 'update_shared_notes', notes: { ...notes, excludedMainPlotIds: ['other'] } },
    ];
    for (const candidate of invalid) expect(parseClientMessage(JSON.stringify(candidate))).toBeNull();
    expect(parseClientMessage('{')).toBeNull();
    expect(parseClientMessage('{"type":"start_match","__proto__":{"type":"ping"}}')).toBeNull();
    expect(parseClientMessage('{"type":"ping","clientTimeMs":1e900}')).toBeNull();
  });

  it('拒绝未知动作、伪造视角字段以及无效的嵌套动作参数', () => {
    const invalid = [
      { type: 'no_such_action', ...gm },
      { type: 'undo', actorSeat: 'spectator' },
      { type: 'place_card', ...hero, deckId: 'deck_0', cardId: 'deck0_move_vertical', target: { ...target, characterId: 'doctor' } },
      { type: 'place_card', ...hero, deckId: 'deck_0', cardId: 'invalid', target },
      { type: 'manual_adjust_token', ...gm, target, tokenType: 'intrigue', delta: 1.5 },
      { type: 'manual_set_phase', ...gm, phase: 'loop_end' },
      { type: 'submit_final_guess', ...hero, guesses: ['person'] },
      { type: 'manual_reveal_info', ...gm, revealIncidentCulprit: { day: 0, culpritId: 'doctor' } },
    ];
    for (const action of invalid) expect(parseClientMessage(JSON.stringify({ type: 'dispatch_action', action }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: 'dispatch_action', action: actions[0], expectedRevision: -1 }))).toBeNull();
  });

  it('拒绝畸形下行以及与接收座位不匹配的快照', () => {
    const invalid = [
      { ...servers[0], protocolVersion: '0.1.0' },
      { ...servers[1], seat: 'protagonist_4' },
      { ...servers[2], members: [{ memberId: 3 }] },
      { ...snapshot, revision: -1 },
      { ...snapshot, viewerSeat: 'protagonist_1' },
      { ...snapshot, legalActions: ['undo'] },
      { ...snapshot, sharedNotes: notes },
      { ...snapshot, view: { ...view, dayState: { ...view.dayState, currentDay: '1' } } },
      { ...snapshot, view: { ...view, hands: { ...view.hands, mastermind: { ...view.hands.mastermind, availableCardIds: [] } } } },
      { ...snapshot, view: { ...view, dayState: { ...view.dayState, placedCards: [{ ...view.dayState.placedCards[0], cardId: 'mm_intrigue_plus_2', cardKind: 'intrigue_plus_2' }] } } },
      { ...servers[4], sharedNotes: { ...notes, text: true } },
      { ...servers[5], code: 'UNKNOWN' },
    ];
    for (const candidate of invalid) expect(parseServerMessage(JSON.stringify(candidate))).toBeNull();
    expect(parseServerMessage('')).toBeNull();
  });
});
