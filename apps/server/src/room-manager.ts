import type { ClientMessage, RoomConfig, PublicRoomSummary } from '@tragedy-looper/protocol';
import { PROTOCOL_VERSION } from '@tragedy-looper/protocol';
import { publicScripts } from './public-scripts.js';
import { RoomError, RoomSession, type RoomConnection } from './room-session.js';

export interface RoomManagerOptions {
  readonly now: () => number;
  readonly roomCode: () => string;
  readonly credential: () => string;
  readonly reconnectGraceMs?: number;
  readonly emptyRoomTtlMs?: number;
  readonly allowIncompleteStart?: boolean;
}

export class RoomManager {
  private readonly rooms = new Map<string, RoomSession>();
  private readonly bindings = new Map<RoomConnection, RoomSession>();
  private readonly graceMs: number;
  private readonly emptyRoomTtlMs: number;

  constructor(private readonly options: RoomManagerOptions) {
    this.graceMs = options.reconnectGraceMs ?? 10 * 60_000;
    this.emptyRoomTtlMs = options.emptyRoomTtlMs ?? this.graceMs;
    if (!Number.isSafeInteger(this.graceMs) || this.graceMs < 0 ||
      !Number.isSafeInteger(this.emptyRoomTtlMs) || this.emptyRoomTtlMs < this.graceMs) {
      throw new RangeError('重连宽限期需为非负整数，空房回收时间需覆盖完整重连宽限期。');
    }
  }

  get roomCount(): number {
    return this.rooms.size;
  }

  listRooms(): readonly PublicRoomSummary[] {
    return [...this.rooms.values()].map((room) => room.summary);
  }

  private create(connection: RoomConnection, message: Extract<ClientMessage, { type: 'create_room' }>): RoomSession {
    const { displayName, mode, playerCount, tableTalk, scriptId, loopCountOverride } = message;
    const script = publicScripts.find((candidate) => candidate.id === scriptId);
    if (!script || (loopCountOverride !== undefined && !script.recommendedLoops.some((option) => option.loops === loopCountOverride))) {
      throw new RoomError('INVALID_SCRIPT_OPTION', '请选择剧本提供的轮回档位。');
    }

    let roomId = this.options.roomCode();
    while (this.rooms.has(roomId)) roomId = this.options.roomCode();
    const config: RoomConfig = {
      mode, playerCount, tableTalk, scriptId, strictMastermindConfirm: message.strictMastermindConfirm ?? true,
      ...(loopCountOverride === undefined ? {} : { loopCountOverride }),
    };
    const room = new RoomSession(roomId, config, script, this.options.allowIncompleteStart ?? false);
    room.add(connection, this.options.credential(), this.options.credential(), displayName, 'mastermind');
    this.rooms.set(roomId, room);
    return room;
  }

  private join(connection: RoomConnection, message: Extract<ClientMessage, { type: 'join_room' }>): RoomSession {
    const room = this.rooms.get(message.roomId);
    if (!room) throw new RoomError('ROOM_NOT_FOUND', '房间不存在或已回收。');
    if (message.reconnectToken !== undefined) {
      const previous = room.reconnect(connection, message.reconnectToken);
      if (previous) {
        this.bindings.delete(previous);
        previous.replace();
      }
    } else {
      room.add(connection, this.options.credential(), this.options.credential(), message.displayName, message.preferredSeat);
    }
    return room;
  }

  handle(connection: RoomConnection, message: ClientMessage): void {
    try {
      const now = this.options.now();
      if (message.type === 'ping') {
        connection.send({ type: 'pong', protocolVersion: PROTOCOL_VERSION, serverTimeMs: now });
        return;
      }
      if (message.type === 'join_room') this.sweep(now);
      const boundRoom = this.bindings.get(connection);
      if (message.type === 'create_room' || message.type === 'join_room') {
        if (boundRoom) throw new RoomError('ALREADY_IN_ROOM', '请先退出当前房间。');
        const room = message.type === 'create_room' ? this.create(connection, message) : this.join(connection, message);
        this.bindings.set(connection, room);
        room.welcome(connection);
        return;
      }
      if (!boundRoom) throw new RoomError('NOT_IN_ROOM', '请先加入房间。');
      if (message.type === 'leave_room') {
        this.bindings.delete(connection);
        boundRoom.disconnect(connection, now);
        return;
      }
      boundRoom.handle(connection, message);
    } catch (error) {
      if (!(error instanceof RoomError)) throw error;
      connection.send({ type: 'error', code: error.code, message: error.message });
    }
  }

  disconnect(connection: RoomConnection): void {
    const room = this.bindings.get(connection);
    if (!room) return;
    this.bindings.delete(connection);
    room.disconnect(connection, this.options.now(), this.graceMs);
  }

  sweep(now = this.options.now()): void {
    for (const [roomId, room] of this.rooms) {
      if (room.sweep(now, this.emptyRoomTtlMs)) this.rooms.delete(roomId);
    }
  }
}
