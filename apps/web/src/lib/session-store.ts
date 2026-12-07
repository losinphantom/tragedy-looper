/**
 * 最近活跃房间重连凭据与邀请链接解析（localStorage 抽象为可注入接口，便于单测）。
 */

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface StoredSession {
  readonly roomId: string;
  readonly reconnectToken: string;
  readonly displayName: string;
  readonly savedAt: number;
}

const SESSION_KEY = 'tl.session.v1';
const NAME_KEY = 'tl.displayName';
/** 服务端重连宽限约 10 分钟，本地凭据保留稍长以覆盖时钟误差，过期即丢弃 */
export const SESSION_MAX_AGE_MS = 15 * 60_000;

const ROOM_ID = /^[A-Z0-9]{6}$/;
const TOKEN = /^[A-Za-z0-9_-]{32,128}$/;

export function normalizeRoomId(input: string): string | undefined {
  const value = input.trim().toUpperCase();
  return ROOM_ID.test(value) ? value : undefined;
}

/**
 * 读优先本标签页 sessionStorage（同一浏览器多开标签互不覆盖凭据），
 * 回退 localStorage（关闭标签后重新打开仍可重连）；写入同时落两处。
 */
export function layeredStorage(primary: KeyValueStorage | undefined, fallback: KeyValueStorage | undefined): KeyValueStorage | undefined {
  if (!primary && !fallback) return undefined;
  const safe = (fn: () => void) => {
    try {
      fn();
    } catch {
      // 某一层不可用时静默降级
    }
  };
  return {
    getItem: (key) => {
      try {
        return primary?.getItem(key) ?? fallback?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    setItem: (key, value) => {
      safe(() => primary?.setItem(key, value));
      safe(() => fallback?.setItem(key, value));
    },
    removeItem: (key) => {
      safe(() => primary?.removeItem(key));
      safe(() => fallback?.removeItem(key));
    },
  };
}

export function browserStorage(): KeyValueStorage | undefined {
  if (typeof window === 'undefined') return undefined;
  const pick = (name: 'sessionStorage' | 'localStorage') => {
    try {
      return window[name];
    } catch {
      return undefined;
    }
  };
  return layeredStorage(pick('sessionStorage'), pick('localStorage'));
}

export function saveSession(storage: KeyValueStorage | undefined, session: Omit<StoredSession, 'savedAt'>, now = Date.now()): void {
  if (!storage) return;
  try {
    storage.setItem(SESSION_KEY, JSON.stringify({ ...session, savedAt: now }));
    storage.setItem(NAME_KEY, session.displayName);
  } catch {
    // 存储不可用时仅失去自动重连能力
  }
}

export function loadSession(storage: KeyValueStorage | undefined, now = Date.now()): StoredSession | undefined {
  if (!storage) return undefined;
  try {
    const raw = storage.getItem(SESSION_KEY);
    if (!raw) return undefined;
    const value = JSON.parse(raw) as Partial<StoredSession>;
    if (typeof value.roomId !== 'string' || !ROOM_ID.test(value.roomId) ||
      typeof value.reconnectToken !== 'string' || !TOKEN.test(value.reconnectToken) ||
      typeof value.displayName !== 'string' || value.displayName.trim().length === 0 ||
      typeof value.savedAt !== 'number' || now - value.savedAt > SESSION_MAX_AGE_MS) {
      storage.removeItem(SESSION_KEY);
      return undefined;
    }
    return value as StoredSession;
  } catch {
    return undefined;
  }
}

/** 在线期间定期续期，保证活跃房间刷新后仍可重连 */
export function touchSession(storage: KeyValueStorage | undefined, now = Date.now()): void {
  const current = loadSession(storage, now);
  if (current) saveSession(storage, current, now);
}

export function clearSession(storage: KeyValueStorage | undefined): void {
  try {
    storage?.removeItem(SESSION_KEY);
  } catch {
    // 忽略
  }
}

export function loadDisplayName(storage: KeyValueStorage | undefined): string {
  try {
    return storage?.getItem(NAME_KEY)?.slice(0, 40) ?? '';
  } catch {
    return '';
  }
}

/** 解析 `?room=XXXXXX` 邀请参数，也兼容直接粘贴完整邀请链接或房间码 */
export function parseInvite(input: string): string | undefined {
  const text = input.trim();
  if (!text) return undefined;
  const direct = normalizeRoomId(text);
  if (direct) return direct;
  try {
    const url = new URL(text, 'http://invite.local');
    const room = url.searchParams.get('room');
    return room ? normalizeRoomId(room) : undefined;
  } catch {
    return undefined;
  }
}

export function buildInviteLink(origin: string, roomId: string): string {
  return `${origin.replace(/\/$/, '')}/?room=${encodeURIComponent(roomId)}`;
}
