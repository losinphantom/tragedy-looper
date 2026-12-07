import { once } from 'node:events';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket, type ClientOptions } from 'ws';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PROTOCOL_VERSION, parseServerMessage, serializeClientMessage, type ClientMessage, type EngineAction,
  type ErrorCode, type MatchSnapshotMessage, type ServerMessage, type SharedNotes,
} from '@tragedy-looper/protocol';
import { getNextLeaderSeat, type PlayerSeatId, type ViewerSeatId } from '@tragedy-looper/shared';
import { createTragedyServer, type TragedyServerOptions } from './index.js';

type Server = ReturnType<typeof createTragedyServer>;
type Frame<T extends ServerMessage['type']> = Extract<ServerMessage, { type: T }>;
type Create = Extract<ClientMessage, { type: 'create_room' }>;
const scriptId = 'script_01_first_script';
const notes: SharedNotes = {
  roleMarks: { boy_student: { brain: 'excluded' } }, excludedMainPlotIds: ['the_sealed_item'],
  excludedSubplotIds: ['circle_of_friends'], text: '主角笔记保密标记–8da96bfe',
};

class WireClient {
  readonly raw: string[] = [];

  constructor(readonly socket: WebSocket) {
    socket.on('message', (data) => this.raw.push(data.toString()));
  }

  send(message: ClientMessage): void {
    this.socket.send(serializeClientMessage(message));
  }

  messages<T extends ServerMessage['type']>(type: T): Frame<T>[] {
    return this.raw.map(parseServerMessage).filter((message): message is Frame<T> => message?.type === type);
  }

  async see<T extends ServerMessage['type']>(
    type: T, match: (message: Frame<T>) => boolean = () => true, after = 0,
  ): Promise<Frame<T>> {
    return vi.waitFor(() => {
      const frame = this.messages(type).slice(after).find(match);
      if (!frame) throw new Error(`未收到符合条件的 ${type}，最后收到 ${this.raw.at(-1)?.slice(0, 240)}`);
      return frame;
    }, { interval: 5 });
  }

  async rejected(message: ClientMessage, code: ErrorCode): Promise<void> {
    const after = this.messages('error').length;
    this.send(message);
    const error = await this.see('error', undefined, after);
    expect(error.code).toBe(code);
  }

  async disconnect(): Promise<void> {
    const closed = once(this.socket, 'close');
    this.socket.close();
    await closed;
  }
}

let server: Server | undefined;
const clients: WireClient[] = [];
afterEach(async () => {
  await server?.close();
  server = undefined;
  const received = clients.splice(0);
  for (const client of received) {
    for (const raw of client.raw) {
      expect(parseServerMessage(raw), `帧未通过协议验证：${raw.slice(0, 300)}`).not.toBeNull();
    }
  }
});

async function start(options: TragedyServerOptions = {}): Promise<Server> {
  server = createTragedyServer({ port: 0, ...options });
  await server.start();
  return server;
}

async function connect(host: Server, options: ClientOptions = {}): Promise<WireClient> {
  const socket = new WebSocket(`ws://127.0.0.1:${host.port}/ws`, options);
  const client = new WireClient(socket);
  clients.push(client);
  await once(socket, 'open');
  return client;
}

async function create(host: Server, options: Partial<Omit<Create, 'type'>> = {}) {
  const gm = await connect(host);
  gm.send({
    type: 'create_room', displayName: '剧作家', playerCount: 2, mode: 'auto', tableTalk: 'open', scriptId, ...options,
  });
  const welcome = await gm.see('session_welcome');
  expect(welcome.seat).toBe('mastermind');
  expect(welcome.isHost).toBe(true);
  return { gm, roomId: welcome.roomId };
}

async function joinRoom(host: Server, roomId: string, seat: ViewerSeatId) {
  const client = await connect(host);
  client.send({ type: 'join_room', roomId, displayName: seat, preferredSeat: seat });
  expect((await client.see('session_welcome')).seat).toBe(seat);
  return client;
}

async function ready(client: WireClient) {
  const { memberId } = await client.see('session_welcome');
  const after = client.messages('room_state').length;
  client.send({ type: 'set_ready', ready: true });
  await client.see('room_state', (frame) => frame.members.some((member) => member.memberId === memberId && member.ready), after);
}

function command(action: EngineAction, expectedRevision?: number): ClientMessage {
  return {
    type: 'dispatch_action', action, ...(expectedRevision === undefined ? {} : { expectedRevision }),
  };
}

async function dispatch(client: WireClient, snapshot: MatchSnapshotMessage, action: EngineAction) {
  client.send(command(action, snapshot.revision));
  return client.see('match_snapshot', (candidate) => candidate.revision === snapshot.revision + 1);
}

async function snapshotRequest(client: WireClient) {
  const after = client.messages('match_snapshot').length;
  client.send({ type: 'request_snapshot' });
  return client.see('match_snapshot', undefined, after);
}

const city = { kind: 'location', locationId: 'city' } as const;
const school = { kind: 'location', locationId: 'school' } as const;
const shrine = { kind: 'location', locationId: 'shrine' } as const;
const boy = { kind: 'character', characterId: 'boy_student' } as const;
const girl = { kind: 'character', characterId: 'girl_student' } as const;
const mm = { actorSeat: 'mastermind' } as const;

async function autoDay(
  seats: ReadonlyMap<PlayerSeatId, WireClient>, initial: MatchSnapshotMessage, strict: boolean,
) {
  const gm = seats.get('mastermind')!;
  const firstDay = initial.view.dayState.currentDay === 1;
  let snapshot = initial;
  for (const [cardId, target] of [
    ['mm_paranoia_plus_1_a', girl], ['mm_paranoia_plus_1_b', city], ['mm_paranoia_minus_1', shrine],
  ] as const) {
    snapshot = await dispatch(gm, snapshot, { type: 'place_card', ...mm, deckId: 'mastermind', cardId, target });
  }
  expect(snapshot.view.dayState.phase).toBe('protagonists_play');
  for (let index = 0; index < 3; index += 1) {
    const day = snapshot.view.dayState;
    const actorSeat = day.activeProtagonistTurnSeat!;
    const deckId = (['deck_0', 'deck_1', 'deck_2'] as const)
      .find((deck) => day.deckOwnership[deck] === actorSeat && !day.placedCards.some((slot) => slot.ownerDeckId === deck))!;
    const plays = {
      deck_0: firstDay ? (['deck0_goodwill_plus_2', boy] as const) : (['deck0_goodwill_plus_1', school] as const),
      deck_1: ['deck1_goodwill_plus_1', shrine],
      deck_2: ['deck2_goodwill_plus_1', city],
    } as const;
    const [cardId, target] = plays[deckId];
    snapshot = await dispatch(seats.get(actorSeat)!, snapshot, { type: 'place_card', actorSeat, deckId, cardId, target });
  }

  expect(snapshot.view.dayState.lastResolvedCards).toHaveLength(6);
  expect(snapshot.view.dayState.phase).toBe('mastermind_abilities');
  snapshot = await dispatch(gm, snapshot, { type: 'end_mastermind_abilities', ...mm });
  const leaderSeat = snapshot.view.dayState.leaderSeat;
  const leader = seats.get(leaderSeat)!;
  if (firstDay) {
    snapshot = await dispatch(leader, snapshot, {
      type: 'request_goodwill_ability', actorSeat: leaderSeat, characterId: 'boy_student',
      abilityId: 'boy_student_calm_student', targetCharacterId: 'girl_student',
    });
    if (strict) {
      expect(snapshot.view.dayState.pendingDecision).toEqual({ kind: 'waiting_for_mastermind', phase: 'goodwill_abilities' });
      const privateView = await gm.see('match_snapshot', (frame) => frame.revision === snapshot.revision);
      expect(privateView.view.dayState.pendingDecision).toMatchObject({ kind: 'resolve_goodwill_refusal', canAccept: true });
      snapshot = await dispatch(gm, snapshot, { type: 'respond_goodwill_refusal', ...mm, accept: true });
    } else {
      expect(snapshot.view.dayState.pendingDecision).toBeUndefined();
    }
    expect(snapshot.view.dayState.characters.girl_student?.paranoia).toBe(0);
  }
  snapshot = await dispatch(leader, snapshot, { type: 'end_goodwill_abilities', actorSeat: leaderSeat });
  if (snapshot.view.playerCount === 3) {
    const transfer = snapshot.view.dayState.pendingDecision;
    expect(transfer?.kind).toBe('transfer_deck_to_next_leader');
    if (transfer?.kind !== 'transfer_deck_to_next_leader') throw new Error('缺少牌组交接');
    const deckId = transfer.transferableDeckIds[0]!;
    snapshot = await dispatch(leader, snapshot, { type: 'transfer_deck_to_next_leader', actorSeat: leaderSeat, deckId });
    expect(snapshot.view.dayState.deckOwnership[deckId]).toBe(snapshot.view.dayState.leaderSeat);
  }
  expect(snapshot.view.dayState.leaderSeat).toBe(getNextLeaderSeat(snapshot.view.playerCount, leaderSeat));
  return snapshot;
}

describe('单端口真实联机', () => {
  it.each([2, 3, 4] as const)('%i 人自动桌从大厅开局并完成两个日回合', async (playerCount) => {
    const host = await start();
    const strict = playerCount !== 4;
    const { gm, roomId } = await create(host, { playerCount, ...(strict ? {} : { strictMastermindConfirm: false }) });
    await gm.rejected({ type: 'start_match' }, 'ROOM_NOT_READY');
    const p1 = await joinRoom(host, roomId, 'spectator');
    p1.send({ type: 'switch_seat', seat: 'protagonist_1' });
    await p1.see('room_state', (frame) => frame.members.some((member) => member.seat === 'protagonist_1'));
    await p1.rejected({ type: 'start_match' }, 'NOT_HOST');
    p1.send({ type: 'switch_seat', seat: 'spectator' });
    await p1.see('room_state', (frame) => frame.members.every((member) => member.seat !== 'protagonist_1'));
    const switched = p1.messages('room_state').length;
    p1.send({ type: 'switch_seat', seat: 'protagonist_1' });
    await p1.see('room_state', (frame) => frame.members.some((member) => member.seat === 'protagonist_1'), switched);
    const seats = new Map<PlayerSeatId, WireClient>([['mastermind', gm], ['protagonist_1', p1]]);
    if (playerCount >= 3) seats.set('protagonist_2', await joinRoom(host, roomId, 'protagonist_2'));
    if (playerCount === 4) seats.set('protagonist_3', await joinRoom(host, roomId, 'protagonist_3'));
    if (playerCount === 2) {
      const guest = await connect(host);
      await guest.rejected({ type: 'join_room', roomId, displayName: '后来者' }, 'ROOM_FULL');
    }

    await Promise.all([...seats.values()].map(ready));
    const readyFrames = p1.messages('room_state').length;
    p1.send({ type: 'set_ready', ready: false });
    await p1.see('room_state', (frame) => frame.members.some((member) => member.seat === 'protagonist_1' && !member.ready), readyFrames);
    await gm.rejected({ type: 'start_match' }, 'ROOM_NOT_READY');
    await ready(p1);

    gm.send({ type: 'start_match' });
    expect((await gm.see('room_state', (frame) => frame.started)).config.strictMastermindConfirm).toBe(strict);
    let snapshot = await gm.see('match_snapshot', (frame) => frame.revision === 0);
    snapshot = await autoDay(seats, snapshot, strict);
    expect(snapshot.view.dayState.currentDay).toBe(2);
    snapshot = await autoDay(seats, snapshot, strict);
    expect(snapshot.view.dayState.currentDay).toBe(3);
    expect(snapshot.view.dayState.incidentRecords[2]?.outcome).toBe('not_triggered');
    await p1.rejected({ type: 'switch_seat', seat: 'spectator' }, 'MATCH_ALREADY_STARTED');
    const spectator = await joinRoom(host, roomId, 'spectator');
    expect((await spectator.see('match_snapshot')).revision).toBe(snapshot.revision);
  });

  it('人工桌多轮回、覆写与撤销，四视角原始帧只含获授权信息', async () => {
    const host = await start();
    const { gm, roomId } = await create(host, { playerCount: 3, mode: 'manual', loopCountOverride: 2 });
    const p1 = await joinRoom(host, roomId, 'protagonist_1');
    const p2 = await joinRoom(host, roomId, 'protagonist_2');
    const spectator = await joinRoom(host, roomId, 'spectator');
    await Promise.all([gm, p1, p2].map(ready));
    gm.send({ type: 'start_match' });
    let snapshot = await gm.see('match_snapshot');
    expect(snapshot.view.loopState.maxLoops).toBe(2);
    snapshot = await dispatch(gm, snapshot, { type: 'place_card', ...mm, deckId: 'mastermind', cardId: 'mm_intrigue_plus_2', target: city });
    snapshot = await dispatch(p1, snapshot, { type: 'place_card', actorSeat: 'protagonist_1', deckId: 'deck_0', cardId: 'deck0_goodwill_plus_2', target: school });
    snapshot = await dispatch(p2, snapshot, { type: 'place_card', actorSeat: 'protagonist_2', deckId: 'deck_2', cardId: 'deck2_forbid_movement', target: shrine });
    expect((await gm.see('match_snapshot', (frame) => frame.revision === snapshot.revision)).legalActions)
      .not.toContain('manual_clear_cards');
    await gm.rejected(command({ type: 'manual_clear_cards', ...mm }, snapshot.revision), 'ILLEGAL_ACTION');
    const privateCardIds = ['mm_intrigue_plus_2', 'deck0_goodwill_plus_2', 'deck2_forbid_movement'];
    for (const [index, client] of [gm, p1, p2, spectator].entries()) {
      await client.see('match_snapshot', (frame) => frame.revision === snapshot.revision);
      const raw = client.raw.join('\n');
      privateCardIds.forEach((cardId, cardIndex) => {
        if (cardIndex === index) expect(raw).toContain(cardId);
        else expect(raw).not.toContain(cardId);
      });
    }

    const revision = snapshot.revision;
    const concurrent = [
      command({ type: 'toggle_gm_override', ...mm, enabled: true }, revision),
      command({ type: 'place_card', actorSeat: 'protagonist_1', deckId: 'deck_1', cardId: 'deck1_goodwill_plus_1', target: city }, revision),
    ] as const;
    gm.send(concurrent[0]);
    p1.send(concurrent[1]);
    await gm.see('match_snapshot', (frame) => frame.revision === revision + 1);
    await vi.waitFor(() => {
      const conflicts = [gm, p1].flatMap((client) => client.messages('error')).filter((error) => error.code === 'REVISION_CONFLICT');
      expect(conflicts).toHaveLength(1);
    });
    snapshot = await snapshotRequest(gm);
    expect(snapshot.revision).toBe(revision + 1);
    if (!snapshot.view.gmOverrideEnabled) {
      snapshot = await dispatch(gm, snapshot, { type: 'toggle_gm_override', ...mm, enabled: true });
    }
    snapshot = await dispatch(gm, snapshot, {
      type: 'gm_override_adjust_token', ...mm, target: city, tokenType: 'intrigue', delta: 2,
    });
    expect(snapshot.view.dayState.locationIntrigue.city).toBe(2);
    snapshot = await dispatch(gm, snapshot, { type: 'undo', ...mm });
    expect(snapshot.view.dayState.locationIntrigue.city).toBe(0);

    const staleRevision = snapshot.revision - 1;
    await p1.rejected(command({ type: 'undo', ...mm }), 'UNAUTHORIZED_SEAT');
    await p1.rejected(command({ type: 'undo', actorSeat: 'protagonist_1' }), 'UNAUTHORIZED_SEAT');
    await p1.rejected(command({ type: 'toggle_gm_override', actorSeat: 'protagonist_1', enabled: false }), 'UNAUTHORIZED_SEAT');
    await p1.rejected(command({ type: 'gm_override_adjust_token', actorSeat: 'protagonist_1', target: city, tokenType: 'intrigue', delta: 1 }), 'UNAUTHORIZED_SEAT');
    await p1.rejected(command({ type: 'place_card', actorSeat: 'protagonist_1', deckId: 'deck_2', cardId: 'deck2_move_vertical', target: city }), 'UNAUTHORIZED_SEAT');
    await p1.rejected(command({ type: 'place_card', actorSeat: 'protagonist_1', deckId: 'deck_0', cardId: 'deck2_move_vertical', target: city }), 'UNAUTHORIZED_SEAT');
    const mmSlot = snapshot.view.dayState.placedCards.find((slot) => slot.ownerDeckId === 'mastermind')!;
    await p1.rejected(command({ type: 'unplace_card', actorSeat: 'protagonist_1', slotId: mmSlot.slotId }), 'UNAUTHORIZED_SEAT');
    await spectator.rejected(command({ type: 'undo', ...mm }), 'UNAUTHORIZED_SEAT');
    await gm.rejected(command({ type: 'manual_reveal_cards', ...mm }, staleRevision), 'REVISION_CONFLICT');
    expect(await snapshotRequest(gm)).toEqual(snapshot);

    p1.send({ type: 'update_shared_notes', notes });
    expect((await p2.see('shared_notes_updated')).sharedNotes).toEqual(notes);
    expect((await snapshotRequest(p1)).sharedNotes).toEqual(notes);
    await gm.rejected({ type: 'update_shared_notes', notes }, 'UNAUTHORIZED_SEAT');
    await spectator.rejected({ type: 'update_shared_notes', notes }, 'UNAUTHORIZED_SEAT');
    snapshot = await dispatch(gm, snapshot, { type: 'manual_reveal_cards', ...mm });
    const revealed = await spectator.see('match_snapshot', (frame) => frame.revision === snapshot.revision);
    expect(revealed.view.dayState.placedCards).toEqual(snapshot.view.dayState.placedCards);
    snapshot = await dispatch(gm, snapshot, { type: 'manual_clear_cards', ...mm });
    expect(snapshot.view.dayState.lastResolvedCards.length).toBeGreaterThanOrEqual(3);
    snapshot = await dispatch(gm, snapshot, { type: 'manual_end_loop', ...mm, outcome: 'rule_loss' });
    snapshot = await dispatch(p1, snapshot, { type: 'start_next_loop', actorSeat: 'protagonist_1' });
    expect(snapshot.view.loopState.currentLoop).toBe(2);
    expect(snapshot.sharedNotes).toEqual(notes);
    snapshot = await dispatch(gm, snapshot, { type: 'manual_end_loop', ...mm, outcome: 'protagonists_win' });
    expect(snapshot.view.loopState.status).toBe('protagonists_win');

    for (const client of [p1, p2, spectator]) {
      await client.see('match_snapshot', (frame) => frame.revision === snapshot.revision);
      for (const raw of client.raw) {
        expect(raw).not.toMatch(/"secretScenario"|"hiddenRolesByCharacter"|"culpritId"|"incidentCulpritsByDay"|"mainPlotId"|"subplotIds"|"assetManifest"/);
        expect(raw).not.toContain('shadow_of_the_ripper');
      }
    }
    for (const client of [gm, spectator]) {
      await snapshotRequest(client);
      for (const raw of client.raw) {
        expect(raw).not.toMatch(/"sharedNotes"|"shared_notes_updated"|"roleMarks"|"excludedMainPlotIds"|"excludedSubplotIds"/);
        expect(raw).not.toContain(notes.text);
      }
    }
    expect(gm.raw.join('\n')).toContain('"secretScenario"');
    expect(p2.raw.join('\n')).toContain(notes.text);
    const rooms = await http(host, '/api/rooms');
    expect(rooms.json).toMatchObject([{ roomId, status: 'finished' }]);
    expect(rooms.body).not.toContain(notes.text);
    expect((await http(host, '/api/scripts')).body).not.toContain(notes.text);
    for (const owner of [gm, p1, p2, spectator]) {
      const { reconnectToken } = await owner.see('session_welcome');
      for (const other of [gm, p1, p2, spectator].filter((candidate) => candidate !== owner)) {
        expect(other.raw.join('\n')).not.toContain(reconnectToken);
      }
    }
  });

  it('轮回间隙和终局开放笔记，重连恢复身份、座位与最新版本', async () => {
    const host = await start({ heartbeatIntervalMs: 100, reconnectGraceMs: 5000 });
    const { gm, roomId } = await create(host, { mode: 'manual', tableTalk: 'time_spiral_only' });
    const p1 = await joinRoom(host, roomId, 'protagonist_1');
    const original = await p1.see('session_welcome');
    await Promise.all([gm, p1].map(ready));
    gm.send({ type: 'start_match' });
    let snapshot = await gm.see('match_snapshot');
    expect((await p1.see('room_state', (frame) => frame.started)).tableTalkAllowed).toBe(false);
    await p1.rejected({ type: 'update_shared_notes', notes }, 'TABLE_TALK_LOCKED');
    await p1.disconnect();
    await gm.see('room_state', (frame) => frame.members.some((member) => member.memberId === original.memberId && !member.online));
    const restored = await connect(host);
    await restored.rejected({
      type: 'join_room', roomId, displayName: '错误凭据', reconnectToken: 'Z'.repeat(43),
    }, 'INVALID_TOKEN');
    await restored.rejected({
      type: 'join_room', roomId, displayName: '尝试抢座', preferredSeat: 'protagonist_1',
    }, 'SEAT_TAKEN');
    snapshot = await dispatch(gm, snapshot, { type: 'manual_end_loop', ...mm, outcome: 'rule_loss' });
    restored.send({
      type: 'join_room', roomId, displayName: '临时昵称', preferredSeat: 'mastermind', reconnectToken: original.reconnectToken,
    });
    expect(await restored.see('session_welcome')).toEqual(original);
    expect((await restored.see('room_state')).tableTalkAllowed).toBe(true);
    expect((await restored.see('match_snapshot')).revision).toBe(snapshot.revision);
    restored.send({ type: 'update_shared_notes', notes });
    expect((await restored.see('shared_notes_updated')).sharedNotes).toEqual(notes);

    const replacement = await connect(host);
    const replaced = once(restored.socket, 'close');
    replacement.send({ type: 'join_room', roomId, displayName: '同一主角', reconnectToken: original.reconnectToken });
    expect(await replacement.see('session_welcome')).toEqual(original);
    expect((await replaced)[0]).toBe(4001);
    snapshot = await dispatch(replacement, snapshot, { type: 'start_next_loop', actorSeat: 'protagonist_1' });
    expect(snapshot.sharedNotes).toEqual(notes);
    expect((await snapshotRequest(replacement)).revision).toBe(snapshot.revision);
    await replacement.rejected({ type: 'update_shared_notes', notes }, 'TABLE_TALK_LOCKED');
    snapshot = await dispatch(gm, snapshot, { type: 'manual_end_loop', ...mm, outcome: 'protagonists_win' });
    expect(snapshot.view.loopState.status).toBe('protagonists_win');
    replacement.send({ type: 'update_shared_notes', notes: { ...notes, text: '终局笔记' } });
    await replacement.see('shared_notes_updated', (frame) => frame.sharedNotes.text === '终局笔记');
  });

  it('非法输入、未激活座位、房间退出和开发启动配置', async () => {
    const host = await start({ allowIncompleteStart: true });
    const { gm, roomId } = await create(host);
    const client = await connect(host);
    client.send({ type: 'ping', clientTimeMs: 0 });
    expect(await client.see('pong')).toMatchObject({ protocolVersion: PROTOCOL_VERSION, serverTimeMs: expect.any(Number) });
    client.socket.send(Buffer.from('二进制'));
    expect((await client.see('error')).code).toBe('INVALID_MESSAGE');
    await client.rejected({ type: 'request_snapshot' }, 'NOT_IN_ROOM');
    await client.rejected({ type: 'join_room', displayName: '未启用席', roomId, preferredSeat: 'protagonist_2' }, 'UNAUTHORIZED_SEAT');
    await client.rejected({ type: 'create_room', displayName: '错误档位', mode: 'auto', tableTalk: 'open', playerCount: 2, scriptId, loopCountOverride: 100 }, 'INVALID_SCRIPT_OPTION');
    await gm.rejected(command({ type: 'toggle_gm_override', ...mm, enabled: true }), 'MATCH_NOT_STARTED');
    const spectator = await joinRoom(host, roomId, 'spectator');
    const oldToken = (await spectator.see('session_welcome')).reconnectToken;
    await spectator.rejected({ type: 'set_ready', ready: true }, 'UNAUTHORIZED_SEAT');
    spectator.send({ type: 'leave_room' });
    await spectator.rejected({ type: 'request_snapshot' }, 'NOT_IN_ROOM');
    await client.rejected({ type: 'join_room', roomId, displayName: '观战者', reconnectToken: oldToken }, 'INVALID_TOKEN');
    gm.send({ type: 'start_match' });
    expect((await gm.see('match_snapshot')).revision).toBe(0);
    await gm.rejected({ type: 'start_match' }, 'MATCH_ALREADY_STARTED');
  });

  it('踢除无 pong 连接并在重连宽限结束后回收空房', async () => {
    const host = await start({ heartbeatIntervalMs: 40, reconnectGraceMs: 200, emptyRoomTtlMs: 300 });
    const { gm, roomId } = await create(host);
    const spectator = await joinRoom(host, roomId, 'spectator');
    const zombie = await connect(host, { autoPong: false });
    zombie.send({ type: 'join_room', roomId, displayName: '无心跳客户端' });
    const welcome = await zombie.see('session_welcome');
    await gm.see('room_state', (frame) => frame.members.some((member) => member.memberId === welcome.memberId && !member.online));
    await gm.see('room_state', (frame) => frame.members.every((member) => member.memberId !== welcome.memberId),
      gm.messages('room_state').findIndex((frame) => frame.members.some((member) => member.memberId === welcome.memberId)));
    await spectator.rejected({ type: 'join_room', roomId, displayName: '已在房间' }, 'ALREADY_IN_ROOM');
    const newcomer = await connect(host);
    await newcomer.rejected({
      type: 'join_room', roomId, displayName: '宽限期已过', reconnectToken: welcome.reconnectToken,
    }, 'INVALID_TOKEN');
    await Promise.all([gm.disconnect(), spectator.disconnect()]);
    await vi.waitFor(async () => {
      expect((await http(host, '/health')).json).toMatchObject({ roomCount: 0, connectionCount: 1 });
    });
    await newcomer.rejected({ type: 'join_room', roomId, displayName: '空房已回收' }, 'ROOM_NOT_FOUND');
    await Promise.all([host.close(), host.close()]);
    expect(host.httpServer.listening).toBe(false);
    expect(host.wss.clients.size).toBe(0);
  });

  it('HTTP 仅公开房间与剧本摘要，托管静态与 SPA 并拒绝越界路径', async () => {
    const fixture = await mkdtemp(join(tmpdir(), 'looper-http-'));
    const webDistDir = join(fixture, 'dist');
    const outside = join(fixture, 'dist-sibling');
    try {
      await mkdir(join(webDistDir, 'assets'), { recursive: true });
      await mkdir(outside);
      await writeFile(join(webDistDir, 'index.html'), '<main>牌桌</main>');
      await writeFile(join(webDistDir, 'assets', 'index.js'), 'export {};');
      await writeFile(join(outside, 'private.txt'), '禁止读取');
      await symlink(outside, join(webDistDir, 'outside'), 'junction');
      const host = await start({ webDistDir });
      expect((await http(host, '/health')).json).toEqual({
        ok: true, protocolVersion: PROTOCOL_VERSION, roomCount: 0, connectionCount: 0,
      });
      const { roomId } = await create(host);
      expect((await http(host, '/health')).json).toMatchObject({ roomCount: 1, connectionCount: 1 });
      const rooms = await http(host, '/api/rooms');
      const scripts = await http(host, '/api/scripts');
      expect(rooms.json).toEqual([{
        roomId, hostDisplayName: '剧作家', mode: 'auto', playerCount: 2, seatedCount: 1, scriptId,
        scriptTitleZh: '初来乍到', status: 'lobby',
      }]);
      expect(scripts.json).toHaveLength(10);
      expect(scripts.json).toContainEqual(expect.objectContaining({
        id: scriptId, defaultLoops: 3, daysPerLoop: 4, recommendedLoops: expect.arrayContaining([expect.objectContaining({ loops: 2 })]),
      }));
      expect(scripts.json).toContainEqual(expect.objectContaining({
        number: 10, publicRuleHints: expect.arrayContaining([expect.stringContaining('友好禁止')]),
      }));
      for (const { body } of [rooms, scripts]) {
        expect(body).not.toMatch(/secretScenario|mainPlotId|subplotIds|hiddenRolesByCharacter|culpritId|mastermindHints|reconnectToken|murder_plan|shadow_of_the_ripper|serial_killer/);
      }
      expect(await http(host, '/')).toMatchObject({ status: 200, body: '<main>牌桌</main>' });
      expect(await http(host, '/rooms/ABC')).toMatchObject({ status: 200, body: '<main>牌桌</main>' });
      expect(await http(host, '/assets/index.js')).toMatchObject({ status: 200, body: 'export {};' });
      expect((await http(host, '/assets/missing.js')).status).toBe(404);
      expect((await http(host, '/api/missing')).status).toBe(404);
      expect((await http(host, '/ws')).status).toBe(426);
      for (const path of ['/../dist-sibling/private.txt', '/%2e%2e/dist-sibling/private.txt', '/%252e%252e/file',
        '/..%5Cdist-sibling%5Cprivate.txt', '/outside/private.txt', '/%00', '/%zz']) {
        expect(await http(host, path)).toMatchObject({ status: 403 });
      }
    } finally {
      await rm(fixture, { recursive: true, force: true });
    }
  });
});

function http(host: Server, path: string): Promise<{ status: number; body: string; json?: unknown }> {
  return new Promise((resolve, reject) => {
    // 保留原始请求路径，避免客户端 URL 规范化先行移除点路径段。
    const req = request({ hostname: '127.0.0.1', port: host.port, method: 'GET', path }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk: string) => { body += chunk; });
      res.on('error', reject);
      res.on('end', () => {
        const json = res.headers['content-type']?.startsWith('application/json') ? JSON.parse(body) as unknown : undefined;
        resolve({ status: res.statusCode ?? 0, body, json });
      });
    });
    req.on('error', reject);
    req.end();
  });
}
