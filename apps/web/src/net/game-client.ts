/**
 * 宿主无关联机客户端：封装 WebSocket 生命周期、断线指数退避重连、
 * revision 冲突静默同步与 localStorage 重连凭据，供 React 以 useSyncExternalStore 订阅。
 */
import {
  parseServerMessage, serializeClientMessage,
  type ClientMessage, type EngineAction, type ErrorCode, type MatchSnapshotMessage, type RoomOptions,
  type RoomStateMessage, type ServerMessage, type SharedNotes,
} from '@tragedy-looper/protocol';
import type { ViewerSeatId } from '@tragedy-looper/shared';
import {
  browserStorage, clearSession, loadSession, saveSession, touchSession, type KeyValueStorage,
} from '../lib/session-store';
import type { ActionDraft } from '../lib/types';

export type ConnectionStatus = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'replaced' | 'closed';

export interface SessionInfo {
  readonly roomId: string;
  readonly memberId: string;
  readonly seat: ViewerSeatId;
  readonly isHost: boolean;
  readonly displayName: string;
}

export interface Toast {
  readonly id: number;
  readonly tone: 'info' | 'warn' | 'error' | 'success';
  readonly text: string;
}

export interface ClientState {
  readonly status: ConnectionStatus;
  readonly session?: SessionInfo | undefined;
  readonly room?: RoomStateMessage | undefined;
  readonly snapshot?: MatchSnapshotMessage | undefined;
  readonly sharedNotes?: SharedNotes | undefined;
  readonly toasts: readonly Toast[];
  /** 正在尝试用本地凭据自动重连 */
  readonly resuming: boolean;
  readonly lastError?: { readonly code: ErrorCode | 'NETWORK'; readonly message: string } | undefined;
}

type Intent =
  | { readonly kind: 'create'; readonly displayName: string; readonly options: RoomOptions }
  | { readonly kind: 'join'; readonly roomId: string; readonly displayName: string; readonly preferredSeat?: ViewerSeatId }
  | { readonly kind: 'resume'; readonly roomId: string; readonly displayName: string; readonly token: string };

const ERROR_TEXT: Partial<Record<ErrorCode, string>> = {
  ROOM_NOT_FOUND: '房间不存在或已回收',
  ROOM_FULL: '玩家座位已满，可选择观战席加入',
  SEAT_TAKEN: '该座位已被占用',
  INVALID_TOKEN: '重连凭据已失效',
  ILLEGAL_ACTION: '当前无法执行此动作',
  TABLE_TALK_LOCKED: '当前时机不能共享笔记',
  ROOM_NOT_READY: '所有启用座位需在线并准备',
};

export interface GameClientOptions {
  readonly url?: string;
  readonly storage?: KeyValueStorage;
  readonly socketFactory?: (url: string) => WebSocket;
}

export class GameClient {
  private state: ClientState = { status: 'idle', toasts: [], resuming: false };
  private readonly listeners = new Set<() => void>();
  private socket: WebSocket | undefined;
  private intent: Intent | undefined;
  private token: string | undefined;
  private displayName = '';
  private retry = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private pingTimer: ReturnType<typeof setInterval> | undefined;
  private toastSeq = 0;
  private readonly storage: KeyValueStorage | undefined;
  private readonly url: string;
  private readonly socketFactory: (url: string) => WebSocket;

  constructor(options: GameClientOptions = {}) {
    this.storage = options.storage ?? browserStorage();
    this.url = options.url ?? defaultSocketUrl();
    this.socketFactory = options.socketFactory ?? ((url) => new WebSocket(url));
  }

  // ---------------------------------------------------------------- 订阅
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getState = (): ClientState => this.state;

  private set(patch: Partial<ClientState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }

  toast(text: string, tone: Toast['tone'] = 'info'): void {
    const id = ++this.toastSeq;
    this.set({ toasts: [...this.state.toasts.slice(-3), { id, text, tone }] });
    setTimeout(() => this.dismissToast(id), tone === 'error' ? 5200 : 3600);
  }

  dismissToast(id: number): void {
    if (!this.state.toasts.some((toast) => toast.id === id)) return;
    this.set({ toasts: this.state.toasts.filter((toast) => toast.id !== id) });
  }

  // ---------------------------------------------------------------- 入口
  /** 启动时调用：存在未过期凭据则自动尝试重连 */
  resumeFromStorage(): boolean {
    const stored = loadSession(this.storage);
    if (!stored) return false;
    this.begin({ kind: 'resume', roomId: stored.roomId, displayName: stored.displayName, token: stored.reconnectToken });
    return true;
  }

  createRoom(displayName: string, options: RoomOptions): void {
    this.begin({ kind: 'create', displayName: displayName.trim(), options });
  }

  joinRoom(roomId: string, displayName: string, preferredSeat?: ViewerSeatId): void {
    this.begin({ kind: 'join', roomId, displayName: displayName.trim(), ...(preferredSeat ? { preferredSeat } : {}) });
  }

  /** 主动离开：使服务端凭据失效并清除本地记录 */
  leave(): void {
    if (this.state.session && this.socket?.readyState === WebSocket.OPEN) this.send({ type: 'leave_room' });
    clearSession(this.storage);
    this.token = undefined;
    this.intent = undefined;
    this.teardown();
    this.set({
      status: 'closed', resuming: false, toasts: this.state.toasts,
      session: undefined, room: undefined, snapshot: undefined, sharedNotes: undefined, lastError: undefined,
    });
  }

  /** 仅断开本窗口（保留凭据，可稍后回来重连） */
  disconnectLocal(): void {
    this.intent = undefined;
    this.teardown();
    this.set({ status: 'closed', resuming: false, session: undefined, room: undefined, snapshot: undefined, sharedNotes: undefined });
  }

  /** 被顶替或失败后手动重试 */
  retryNow(): void {
    const stored = loadSession(this.storage);
    if (stored) {
      this.begin({ kind: 'resume', roomId: stored.roomId, displayName: stored.displayName, token: stored.reconnectToken });
    }
  }

  switchSeat(seat: ViewerSeatId): void {
    this.send({ type: 'switch_seat', seat });
  }

  setReady(ready: boolean): void {
    this.send({ type: 'set_ready', ready });
  }

  startMatch(): void {
    this.send({ type: 'start_match' });
  }

  requestSnapshot(): void {
    this.send({ type: 'request_snapshot' });
  }

  /** 派发引擎动作：自动补齐绑定座位与 expectedRevision */
  dispatch(draft: ActionDraft): boolean {
    const seat = this.state.session?.seat;
    const snapshot = this.state.snapshot;
    if (!seat || seat === 'spectator' || !snapshot) return false;
    const action = { ...draft, actorSeat: seat } as EngineAction;
    return this.send({ type: 'dispatch_action', action, expectedRevision: snapshot.revision });
  }

  updateSharedNotes(notes: SharedNotes): void {
    this.send({ type: 'update_shared_notes', notes });
  }

  // ---------------------------------------------------------------- 连接
  private begin(intent: Intent): void {
    this.intent = intent;
    this.displayName = intent.displayName;
    this.token = intent.kind === 'resume' ? intent.token : undefined;
    this.retry = 0;
    this.teardown();
    this.set({ resuming: intent.kind === 'resume', lastError: undefined });
    this.open();
  }

  private open(): void {
    clearTimeout(this.retryTimer);
    this.set({ status: this.state.session ? 'reconnecting' : 'connecting' });
    let socket: WebSocket;
    try {
      socket = this.socketFactory(this.url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.socket = socket;
    socket.onopen = () => {
      if (this.socket !== socket) return;
      this.retry = 0;
      this.sendIntent();
      clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => {
        this.send({ type: 'ping', clientTimeMs: Date.now() });
        touchSession(this.storage);
      }, 20_000);
      this.send({ type: 'ping', clientTimeMs: Date.now() });
    };
    socket.onmessage = (event) => {
      if (this.socket !== socket || typeof event.data !== 'string') return;
      const message = parseServerMessage(event.data);
      if (!message) {
        this.toast('收到无法解析的服务端消息，已请求重新同步', 'warn');
        this.requestSnapshot();
        return;
      }
      this.receive(message);
    };
    socket.onclose = (event) => {
      if (this.socket !== socket) return;
      this.socket = undefined;
      clearInterval(this.pingTimer);
      if (event.code === 4001) {
        this.intent = undefined;
        this.set({ status: 'replaced', resuming: false });
        return;
      }
      if (this.intent) this.scheduleReconnect();
      else this.set({ status: 'closed' });
    };
    socket.onerror = () => {
      // onclose 会紧随其后触发，统一在 onclose 中处理
    };
  }

  private sendIntent(): void {
    const intent = this.intent;
    if (!intent) return;
    if (this.token && this.state.session) {
      // 断线重连：沿用最新凭据回到原座位
      this.send({ type: 'join_room', roomId: this.state.session.roomId, displayName: this.displayName, reconnectToken: this.token });
      return;
    }
    switch (intent.kind) {
      case 'create':
        this.send({ type: 'create_room', displayName: intent.displayName, ...intent.options });
        return;
      case 'join':
        this.send({
          type: 'join_room', roomId: intent.roomId, displayName: intent.displayName,
          ...(intent.preferredSeat ? { preferredSeat: intent.preferredSeat } : {}),
        });
        return;
      case 'resume':
        this.send({ type: 'join_room', roomId: intent.roomId, displayName: intent.displayName, reconnectToken: intent.token });
    }
  }

  private scheduleReconnect(): void {
    if (!this.intent) return;
    const delay = Math.min(8000, 500 * 2 ** this.retry) + Math.floor(Math.random() * 250);
    this.retry += 1;
    this.set({ status: this.state.session ? 'reconnecting' : 'connecting' });
    if (this.retry > 12) {
      this.set({ status: 'closed', lastError: { code: 'NETWORK', message: '无法连接服务器，请检查网络后重试' } });
      return;
    }
    this.retryTimer = setTimeout(() => this.open(), delay);
  }

  private teardown(): void {
    clearTimeout(this.retryTimer);
    clearInterval(this.pingTimer);
    const socket = this.socket;
    this.socket = undefined;
    if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
      socket.close(1000, 'client closing');
    }
  }

  private send(message: ClientMessage): boolean {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(serializeClientMessage(message));
    return true;
  }

  // ---------------------------------------------------------------- 下行
  private receive(message: ServerMessage): void {
    switch (message.type) {
      case 'pong': {
        return;
      }
      case 'session_welcome': {
        this.token = message.reconnectToken;
        // 只在首次获得凭据时切换为断线重连意图；后续重连沿用 session
        this.intent = { kind: 'resume', roomId: message.roomId, displayName: this.displayName, token: message.reconnectToken };
        saveSession(this.storage, { roomId: message.roomId, reconnectToken: message.reconnectToken, displayName: this.displayName });
        const wasReconnect = this.state.status === 'reconnecting' || this.state.resuming;
        this.set({
          status: 'open', resuming: false, lastError: undefined,
          session: {
            roomId: message.roomId, memberId: message.memberId, seat: message.seat,
            isHost: message.isHost, displayName: this.displayName,
          },
        });
        if (wasReconnect) this.toast('已重新连接，座位已恢复', 'success');
        return;
      }
      case 'room_state': {
        const session = this.state.session;
        const me = session ? message.members.find((member) => member.memberId === session.memberId) : undefined;
        this.set({
          room: message,
          ...(session && me ? { session: { ...session, seat: me.seat, isHost: me.isHost } } : {}),
        });
        return;
      }
      case 'match_snapshot': {
        this.set({
          snapshot: message,
          ...(message.sharedNotes ? { sharedNotes: message.sharedNotes } : {}),
        });
        return;
      }
      case 'shared_notes_updated': {
        this.set({ sharedNotes: message.sharedNotes });
        return;
      }
      case 'error': {
        this.handleError(message.code, message.message);
      }
    }
  }

  private handleError(code: ErrorCode, message: string): void {
    if (code === 'REVISION_CONFLICT') {
      this.requestSnapshot();
      this.toast('对局已被其他玩家更新，已自动同步最新盘面，请重新操作', 'warn');
      return;
    }
    // 凭据失效或房间已回收：仅在自动重连阶段（尚未处于 open）才回退到大厅
    const resumeFailed = (code === 'INVALID_TOKEN' || code === 'ROOM_NOT_FOUND') &&
      this.token !== undefined && this.state.status !== 'open';
    if (resumeFailed) {
      clearSession(this.storage);
      this.intent = undefined;
      this.token = undefined;
      this.teardown();
      this.set({
        status: 'closed', resuming: false, session: undefined, room: undefined, snapshot: undefined,
        lastError: { code, message: code === 'INVALID_TOKEN' ? '上次的房间凭据已失效，请重新加入' : '房间不存在或已被回收' },
      });
      return;
    }
    if (!this.state.session) {
      // 建房/入房失败：停止重试并回到大厅显示原因
      this.intent = undefined;
      this.teardown();
      this.set({ status: 'closed', resuming: false, lastError: { code, message: ERROR_TEXT[code] ?? message } });
      return;
    }
    this.set({ lastError: { code, message } });
    this.toast(ERROR_TEXT[code] ? `${ERROR_TEXT[code]}：${message}` : message, 'error');
  }
}

export function defaultSocketUrl(): string {
  if (typeof location === 'undefined') return 'ws://127.0.0.1:3000/ws';
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
}
