import { getActionCardById } from '@tragedy-looper/content';
import { createMatch, getLegalActions, projectView, reduce, type EngineMatchState } from '@tragedy-looper/engine';
import {
  PROTOCOL_VERSION, type ClientMessage, type EngineAction, type ErrorCode, type PublicRoomSummary,
  type PublicScriptInfo, type RoomConfig, type RoomMember, type RoomStateMessage, type ServerMessage, type SharedNotes,
} from '@tragedy-looper/protocol';
import { getActiveProtagonistSeats, type PlayerSeatId, type ViewerSeatId } from '@tragedy-looper/shared';

export interface RoomConnection {
  send(message: ServerMessage): void;
  replace(): void;
}

interface Member {
  readonly id: string;
  readonly displayName: string;
  readonly token: string;
  seat: ViewerSeatId;
  ready: boolean;
  connection: RoomConnection | undefined;
  expiresAt: number | undefined;
}

export class RoomError extends Error {
  constructor(readonly code: ErrorCode, message: string) {
    super(message);
  }
}

const mastermindActions = new Set<EngineAction['type']>([
  'toggle_gm_override', 'undo', 'choose_henchman_location', 'resolve_cultist_forbid_intrigue',
  'use_mastermind_ability', 'end_mastermind_abilities', 'respond_goodwill_refusal', 'informer_select_subplot',
  'resolve_incident_choice', 'choose_serial_killer_order', 'resolve_day_end_ability',
]);
const isProtagonist = (seat: ViewerSeatId) => seat !== 'mastermind' && seat !== 'spectator';

type RoomCommand = Exclude<ClientMessage, { type: 'ping' | 'create_room' | 'join_room' | 'leave_room' }>;

function availableActions(state: EngineMatchState, legalActions: readonly EngineAction['type'][]) {
  // 收牌会公开归档牌面，须先统一翻开暗置牌。
  return state.dayState.placedCards.some((card) => !card.faceUp)
    ? legalActions.filter((action) => action !== 'manual_clear_cards')
    : legalActions;
}

export class RoomSession {
  private readonly members = new Map<string, Member>();
  private readonly activeSeats: readonly PlayerSeatId[];
  private hostId: string | undefined;
  private match: EngineMatchState | undefined;
  private revision = 0;
  private notes: SharedNotes = { roleMarks: {}, excludedMainPlotIds: [], excludedSubplotIds: [], text: '' };
  private emptySince: number | undefined;

  constructor(
    readonly roomId: string,
    private readonly config: RoomConfig,
    private readonly script: PublicScriptInfo,
    private readonly allowIncompleteStart: boolean,
  ) {
    this.activeSeats = ['mastermind', ...getActiveProtagonistSeats(config.playerCount)];
  }

  get summary(): PublicRoomSummary {
    return {
      roomId: this.roomId,
      hostDisplayName: this.members.get(this.hostId ?? '')?.displayName ?? '',
      mode: this.config.mode,
      playerCount: this.config.playerCount,
      seatedCount: [...this.members.values()].filter((member) => member.seat !== 'spectator').length,
      scriptId: this.script.id,
      scriptTitleZh: this.script.titleZh,
      status: this.finished ? 'finished' : this.match ? 'playing' : 'lobby',
    };
  }

  private get finished(): boolean {
    const status = this.match?.loopState.status;
    return status === 'protagonists_win' || status === 'mastermind_win';
  }

  private get tableTalkAllowed(): boolean {
    return this.match !== undefined && (
      this.config.tableTalk === 'open' || this.match.loopState.status === 'time_spiral' || this.finished
    );
  }

  private occupant(seat: PlayerSeatId): Member | undefined {
    return [...this.members.values()].find((member) => member.seat === seat);
  }

  private checkSeat(seat: ViewerSeatId): void {
    if (seat === 'spectator') return;
    if (!this.activeSeats.includes(seat)) throw new RoomError('UNAUTHORIZED_SEAT', '该座位未启用。');
    if (this.occupant(seat)) throw new RoomError('SEAT_TAKEN', '该座位已被占用或保留。');
    if (this.match) throw new RoomError('MATCH_ALREADY_STARTED', '开局后新成员只能观战。');
  }

  private memberFor(connection: RoomConnection): Member {
    const member = [...this.members.values()].find((candidate) => candidate.connection === connection);
    if (!member) throw new RoomError('NOT_IN_ROOM', '请先加入房间。');
    return member;
  }

  add(connection: RoomConnection, id: string, token: string, displayName: string, preferredSeat?: ViewerSeatId): void {
    const seat = preferredSeat ?? (this.match ? 'spectator' : this.activeSeats.find((candidate) => !this.occupant(candidate)));
    if (!seat) throw new RoomError('ROOM_FULL', '玩家座位已满，可以选择观战席加入。');
    this.checkSeat(seat);
    this.members.set(id, {
      id, token, displayName: displayName.trim(), seat, ready: false, connection, expiresAt: undefined,
    });
    this.hostId ??= id;
    this.emptySince = undefined;
  }

  reconnect(connection: RoomConnection, token: string): RoomConnection | undefined {
    const member = [...this.members.values()].find((candidate) => candidate.token === token);
    if (!member) throw new RoomError('INVALID_TOKEN', '重连凭据无效或已过期。');
    const previous = member.connection;
    member.connection = connection;
    member.expiresAt = undefined;
    this.emptySince = undefined;
    return previous;
  }

  welcome(connection: RoomConnection): void {
    const member = this.memberFor(connection);
    connection.send({
      type: 'session_welcome', protocolVersion: PROTOCOL_VERSION, roomId: this.roomId, memberId: member.id,
      reconnectToken: member.token, seat: member.seat, isHost: member.id === this.hostId,
    });
    this.broadcastRoomState();
    this.sendSnapshot(member);
  }

  private roomState(): RoomStateMessage {
    const members: RoomMember[] = [...this.members.values()].map((member) => ({
      memberId: member.id, displayName: member.displayName, seat: member.seat, ready: member.ready,
      online: member.connection !== undefined, isHost: member.id === this.hostId,
    }));
    return {
      type: 'room_state', roomId: this.roomId, config: this.config, members,
      started: this.match !== undefined, tableTalkAllowed: this.tableTalkAllowed,
    };
  }

  private broadcastRoomState(): void {
    const state = this.roomState();
    for (const member of this.members.values()) member.connection?.send(state);
  }

  private sendSnapshot(member: Member): void {
    if (!this.match || !member.connection) return;
    const view = projectView(this.match, member.seat);
    const legalActions = availableActions(this.match, view.legalActions);
    member.connection.send({
      type: 'match_snapshot', protocolVersion: PROTOCOL_VERSION, roomId: this.roomId, viewerSeat: member.seat,
      revision: this.revision, view: { ...view, legalActions }, legalActions,
      ...(isProtagonist(member.seat) ? { sharedNotes: this.notes } : {}),
    });
  }

  private broadcastSnapshots(): void {
    for (const member of this.members.values()) this.sendSnapshot(member);
  }

  private start(member: Member): void {
    if (member.id !== this.hostId) throw new RoomError('NOT_HOST', '仅房主可开局。');
    if (this.match) throw new RoomError('MATCH_ALREADY_STARTED', '房间已开局。');
    if (!this.allowIncompleteStart && !this.activeSeats.every((seat) => {
      const occupant = this.occupant(seat);
      return occupant?.connection !== undefined && occupant.ready;
    })) {
      throw new RoomError('ROOM_NOT_READY', '所有启用座位均需有人在线并已准备。');
    }
    this.match = createMatch({
      matchId: this.roomId, mode: this.config.mode, playerCount: this.config.playerCount,
      tableTalk: this.config.tableTalk, scriptId: this.config.scriptId,
      strictMastermindConfirm: this.config.strictMastermindConfirm,
      ...(this.config.loopCountOverride === undefined ? {} : { maxLoops: this.config.loopCountOverride }),
    });
    this.broadcastRoomState();
    this.broadcastSnapshots();
  }

  private dispatch(member: Member, action: EngineAction, expectedRevision?: number): void {
    const seat = member.seat;
    if (seat === 'spectator' || seat !== action.actorSeat || !this.activeSeats.includes(seat) ||
      (seat !== 'mastermind' && (mastermindActions.has(action.type) ||
        action.type.startsWith('gm_override_') || action.type.startsWith('manual_')))) {
      throw new RoomError('UNAUTHORIZED_SEAT', '当前座位无权执行此动作。');
    }
    const state = this.match;
    if (!state) throw new RoomError('MATCH_NOT_STARTED', '房间尚未开局。');
    if (expectedRevision !== undefined && expectedRevision !== this.revision) {
      throw new RoomError('REVISION_CONFLICT', '对局已更新，请获取最新快照后重试。');
    }

    const slot = action.type === 'unplace_card'
      ? state.dayState.placedCards.find((card) => card.slotId === action.slotId)
      : undefined;
    if (((action.type === 'place_card' || action.type === 'transfer_deck_to_next_leader') &&
        state.dayState.deckOwnership[action.deckId] !== seat) ||
      (action.type === 'place_card' && getActionCardById(action.cardId).deckId !== action.deckId) ||
      (slot && state.dayState.deckOwnership[slot.ownerDeckId] !== seat)) {
      throw new RoomError('UNAUTHORIZED_SEAT', '当前座位无权操作此牌组。');
    }
    if (!availableActions(state, getLegalActions(state, seat)).includes(action.type)) {
      throw new RoomError('ILLEGAL_ACTION', '当前无法执行此动作。');
    }

    const oldTalkAllowed = this.tableTalkAllowed;
    let nextState: EngineMatchState;
    try {
      nextState = reduce(state, { ...action, actorSeat: seat }).nextState;
    } catch {
      // 引擎诊断可能引用私有待决状态、身份或剧情，不直接回传。
      throw new RoomError('ILLEGAL_ACTION', '当前无法执行此动作。');
    }
    if (state === nextState) return;
    this.match = nextState;
    this.revision += 1;
    if (oldTalkAllowed !== this.tableTalkAllowed) this.broadcastRoomState();
    this.broadcastSnapshots();
  }

  handle(connection: RoomConnection, command: RoomCommand): void {
    const member = this.memberFor(connection);
    switch (command.type) {
      case 'switch_seat':
        if (this.match) throw new RoomError('MATCH_ALREADY_STARTED', '开局后座位锁定。');
        if (member.seat === command.seat) return;
        this.checkSeat(command.seat);
        member.seat = command.seat;
        member.ready = false;
        this.broadcastRoomState();
        return;
      case 'set_ready':
        if (this.match) throw new RoomError('MATCH_ALREADY_STARTED', '房间已开局。');
        if (member.seat === 'spectator') throw new RoomError('UNAUTHORIZED_SEAT', '观战成员无需准备。');
        member.ready = command.ready;
        this.broadcastRoomState();
        return;
      case 'start_match':
        this.start(member);
        return;
      case 'dispatch_action':
        this.dispatch(member, command.action, command.expectedRevision);
        return;
      case 'update_shared_notes':
        if (!isProtagonist(member.seat)) throw new RoomError('UNAUTHORIZED_SEAT', '仅在座主角可共享笔记。');
        if (!this.match) throw new RoomError('MATCH_NOT_STARTED', '房间尚未开局。');
        if (!this.tableTalkAllowed) throw new RoomError('TABLE_TALK_LOCKED', '当前时机不能共享笔记。');
        this.notes = command.notes;
        for (const recipient of this.members.values()) {
          if (isProtagonist(recipient.seat)) {
            recipient.connection?.send({ type: 'shared_notes_updated', roomId: this.roomId, sharedNotes: this.notes });
          }
        }
        return;
      case 'request_snapshot':
        connection.send(this.roomState());
        this.sendSnapshot(member);
    }
  }

  disconnect(connection: RoomConnection, now: number, graceMs?: number): void {
    const member = this.memberFor(connection);
    if (graceMs === undefined) {
      this.members.delete(member.id);
      this.electHost();
    } else {
      member.connection = undefined;
      member.expiresAt = now + graceMs;
    }
    if (![...this.members.values()].some((candidate) => candidate.connection)) this.emptySince ??= now;
    this.broadcastRoomState();
  }

  private electHost(): void {
    if (this.hostId && this.members.has(this.hostId)) return;
    const remaining = [...this.members.values()];
    this.hostId = (remaining.find((member) => member.connection && member.seat !== 'spectator') ??
      remaining.find((member) => member.connection) ?? remaining[0])?.id;
  }

  sweep(now: number, emptyRoomTtlMs: number): boolean {
    if (this.emptySince !== undefined && this.emptySince + emptyRoomTtlMs <= now) return true;
    let changed = false;
    for (const member of this.members.values()) {
      if (member.expiresAt !== undefined && member.expiresAt <= now) {
        this.members.delete(member.id);
        changed = true;
      }
    }
    if (changed) {
      this.electHost();
      this.broadcastRoomState();
    }
    return false;
  }
}
