import { describe, expect, it } from 'vitest';
import {
  SESSION_MAX_AGE_MS, buildInviteLink, clearSession, layeredStorage, loadDisplayName, loadSession, normalizeRoomId, parseInvite,
  saveSession, touchSession, type KeyValueStorage,
} from './session-store';

function memoryStorage(): KeyValueStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

const token = 'A'.repeat(43);

describe('重连凭据存储', () => {
  it('保存后可读取，并记住昵称', () => {
    const storage = memoryStorage();
    saveSession(storage, { roomId: 'AB12CD', reconnectToken: token, displayName: '侦探' }, 1000);
    expect(loadSession(storage, 2000)).toEqual({ roomId: 'AB12CD', reconnectToken: token, displayName: '侦探', savedAt: 1000 });
    expect(loadDisplayName(storage)).toBe('侦探');
  });

  it('超过有效期或格式非法即丢弃', () => {
    const storage = memoryStorage();
    saveSession(storage, { roomId: 'AB12CD', reconnectToken: token, displayName: '侦探' }, 0);
    expect(loadSession(storage, SESSION_MAX_AGE_MS + 1)).toBeUndefined();
    expect(loadSession(storage, 0)).toBeUndefined();
    saveSession(storage, { roomId: 'bad', reconnectToken: token, displayName: '侦探' }, 0);
    expect(loadSession(storage, 0)).toBeUndefined();
    storage.setItem('tl.session.v1', '{oops');
    expect(loadSession(storage, 0)).toBeUndefined();
  });

  it('续期刷新时间戳，主动离开清除凭据', () => {
    const storage = memoryStorage();
    saveSession(storage, { roomId: 'AB12CD', reconnectToken: token, displayName: '侦探' }, 0);
    touchSession(storage, SESSION_MAX_AGE_MS - 10);
    expect(loadSession(storage, SESSION_MAX_AGE_MS + 100)?.savedAt).toBe(SESSION_MAX_AGE_MS - 10);
    clearSession(storage);
    expect(loadSession(storage)).toBeUndefined();
  });

  it('存储不可用时静默降级', () => {
    expect(loadSession(undefined)).toBeUndefined();
    expect(() => saveSession(undefined, { roomId: 'AB12CD', reconnectToken: token, displayName: 'x' })).not.toThrow();
  });
});

describe('分层存储（标签页优先）', () => {
  it('读取优先本标签页，写入与清除同时作用两层', () => {
    const tab = memoryStorage();
    const shared = memoryStorage();
    const storage = layeredStorage(tab, shared)!;
    shared.setItem('k', '其他标签写入');
    expect(storage.getItem('k')).toBe('其他标签写入');
    storage.setItem('k', '本标签');
    expect(tab.getItem('k')).toBe('本标签');
    expect(shared.getItem('k')).toBe('本标签');
    shared.setItem('k', '其他标签覆盖');
    expect(storage.getItem('k')).toBe('本标签');
    storage.removeItem('k');
    expect(storage.getItem('k')).toBeNull();
    expect(layeredStorage(undefined, undefined)).toBeUndefined();
  });
});

describe('邀请链接', () => {
  it('解析房间码、?room= 参数与完整链接', () => {
    expect(normalizeRoomId(' ab12cd ')).toBe('AB12CD');
    expect(parseInvite('ab12cd')).toBe('AB12CD');
    expect(parseInvite('?room=ab12cd')).toBe('AB12CD');
    expect(parseInvite('http://192.168.1.5:3000/?room=AB12CD&x=1')).toBe('AB12CD');
    expect(parseInvite('?room=TOO-LONG')).toBeUndefined();
    expect(parseInvite('')).toBeUndefined();
  });

  it('生成可分享链接', () => {
    expect(buildInviteLink('http://127.0.0.1:3000/', 'AB12CD')).toBe('http://127.0.0.1:3000/?room=AB12CD');
  });
});
