import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { PublicRoomSummary, PublicScriptInfo, RoomOptions } from '@tragedy-looper/protocol';
import type { GameMode, PlayerCount, TableTalkMode } from '@tragedy-looper/shared';
import { MODE_DESCRIPTIONS, MODE_LABELS, TABLE_TALK_LABELS } from '../../lib/labels';
import { browserStorage, loadDisplayName, loadSession, parseInvite } from '../../lib/session-store';
import { tragedySet } from '../../lib/catalog';
import { useClient, useClientState } from '../../net/use-client';

const STATUS_LABEL: Record<PublicRoomSummary['status'], string> = { lobby: '候场中', playing: '对局中', finished: '已终局' };

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(path, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`${res.status}`);
  return (await res.json()) as T;
}

export function Lobby() {
  const client = useClient();
  const state = useClientState();
  const storage = browserStorage();
  const inviteRoom = useMemo(() => parseInvite(typeof location === 'undefined' ? '' : location.search) ?? '', []);
  const [name, setName] = useState(() => loadDisplayName(storage));
  const [joinCode, setJoinCode] = useState(inviteRoom);
  const [scripts, setScripts] = useState<readonly PublicScriptInfo[]>([]);
  const [rooms, setRooms] = useState<readonly PublicRoomSummary[]>([]);
  const [loadError, setLoadError] = useState<string>();
  const [scriptId, setScriptId] = useState<PublicScriptInfo['id']>();
  const [mode, setMode] = useState<GameMode>('auto');
  const [playerCount, setPlayerCount] = useState<PlayerCount>(2);
  const [tableTalk, setTableTalk] = useState<TableTalkMode>('open');
  const [loops, setLoops] = useState<number>();
  const [strict, setStrict] = useState(true);
  const stored = loadSession(storage);

  useEffect(() => {
    fetchJson<PublicScriptInfo[]>('/api/scripts')
      .then((list) => {
        setScripts(list);
        setScriptId((current) => current ?? list[0]?.id);
      })
      .catch(() => setLoadError('剧本列表加载失败，请确认服务端已启动'));
  }, []);

  useEffect(() => {
    let alive = true;
    const load = () => fetchJson<PublicRoomSummary[]>('/api/rooms').then((list) => alive && setRooms(list)).catch(() => undefined);
    void load();
    const timer = setInterval(load, 4000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  const script = scripts.find((candidate) => candidate.id === scriptId);
  useEffect(() => {
    setLoops(script?.defaultLoops);
  }, [script?.id, script?.defaultLoops]);

  const busy = state.status === 'connecting' || state.resuming;
  const nameOk = name.trim().length > 0 && name.trim().length <= 40;
  const parsedJoin = parseInvite(joinCode);

  const create = () => {
    if (!script || !nameOk) return;
    const options: RoomOptions = {
      mode, playerCount, tableTalk, scriptId: script.id, strictMastermindConfirm: strict,
      ...(loops !== undefined && loops !== script.defaultLoops ? { loopCountOverride: loops } : {}),
    };
    client.createRoom(name, options);
  };

  const join = (roomId: string, spectator = false) => {
    if (!nameOk) return;
    if (inviteRoom) history.replaceState(null, '', location.pathname);
    client.joinRoom(roomId, name, spectator ? 'spectator' : undefined);
  };

  return (
    <div className="tl-lobby">
      <div className="tl-lobby-veil" aria-hidden />
      <header className="tl-lobby-head">
        <div className="tl-brand">
          <span className="tl-brand-mark">惨</span>
          <div>
            <strong>惨剧轮回</strong>
            <span className="tl-brand-sub">TRAGEDY LOOPER · 联机档案桌</span>
          </div>
        </div>
        <div className="tl-lobby-identity">
          <label className="tl-field-inline">
            <span>代号</span>
            <input
              value={name}
              maxLength={40}
              placeholder="输入你的昵称"
              onChange={(event) => setName(event.target.value)}
              aria-invalid={!nameOk}
            />
          </label>
        </div>
      </header>

      {!state.resuming && stored && (
        <div className="tl-lobby-banner">
          <span>你在房间 <b>{stored.roomId}</b> 仍保留着座位（约 10 分钟内有效）。</span>
          <button type="button" className="tl-btn tl-btn-small tl-btn-primary" onClick={() => client.retryNow()}>回到房间</button>
          <button type="button" className="tl-btn tl-btn-small tl-btn-ghost" onClick={() => client.leave()}>放弃座位</button>
        </div>
      )}
      {(state.resuming || state.lastError || loadError) && (
        <div className={`tl-lobby-banner ${state.lastError || loadError ? 'is-warn' : ''}`}>
          {state.resuming
            ? <span className="tl-spinner-text">正在用上次凭据恢复房间 {stored?.roomId ?? ''} 的座位…</span>
            : <span>{state.lastError?.message ?? loadError}</span>}
          {state.resuming && (
            <button type="button" className="tl-btn tl-btn-ghost" onClick={() => client.leave()}>放弃重连</button>
          )}
        </div>
      )}

      <main className="tl-lobby-main">
        <section className="tl-panel tl-lobby-create" aria-label="建立新房间">
          <div className="tl-panel-title">
            <span className="tl-kicker">NEW CASE FILE</span>
            <h2>建立新的惨剧</h2>
          </div>
          <div className="tl-script-list" role="listbox" aria-label="官方基础剧本">
            {scripts.map((item) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={item.id === scriptId}
                className={`tl-script-card ${item.id === scriptId ? 'is-active' : ''}`}
                onClick={() => setScriptId(item.id)}
              >
                <span className="tl-script-no">#{item.number}</span>
                <span className="tl-script-title">{item.titleZh}</span>
                <span className="tl-script-en">{item.titleEn}</span>
                <span className="tl-script-meta">
                  {tragedySet(item.tragedySetId)?.nameZh} · {item.defaultLoops} 轮 × {item.daysPerLoop} 天
                </span>
              </button>
            ))}
            {scripts.length === 0 && !loadError && <div className="tl-empty">正在调取剧本档案…</div>}
          </div>

          <div className="tl-create-options">
            <OptionGroup label="模式">
              {(['auto', 'manual'] as const).map((value) => (
                <Chip key={value} active={mode === value} onClick={() => setMode(value)} title={MODE_DESCRIPTIONS[value]}>
                  {MODE_LABELS[value]}
                </Chip>
              ))}
            </OptionGroup>
            <OptionGroup label="人数">
              {([2, 3, 4] as const).map((value) => (
                <Chip key={value} active={playerCount === value} onClick={() => setPlayerCount(value)}>
                  {value} 人
                </Chip>
              ))}
            </OptionGroup>
            <OptionGroup label="表台交流">
              {(['open', 'time_spiral_only'] as const).map((value) => (
                <Chip key={value} active={tableTalk === value} onClick={() => setTableTalk(value)}>
                  {TABLE_TALK_LABELS[value]}
                </Chip>
              ))}
            </OptionGroup>
            <OptionGroup label="轮回数">
              {script?.recommendedLoops.map((option) => (
                <Chip
                  key={option.loops}
                  active={loops === option.loops}
                  onClick={() => setLoops(option.loops)}
                  title={`难度 ${option.difficulty}`}
                >
                  {option.loops} 轮 · {option.labelZh}
                </Chip>
              ))}
            </OptionGroup>
            <label className="tl-toggle-line" title="Auto 模式下所有非免疫好感能力都需剧作家确认，消除时序侧信道">
              <input type="checkbox" checked={strict} onChange={(event) => setStrict(event.target.checked)} />
              <span>严格剧作家确认（防时序侧信道）</span>
            </label>
          </div>
          {script && script.publicRuleHints.length > 0 && (
            <ul className="tl-rule-hints">
              {script.publicRuleHints.map((hint) => <li key={hint}>{hint}</li>)}
            </ul>
          )}
          <div className="tl-create-foot">
            <span className="tl-muted">{MODE_DESCRIPTIONS[mode]}</span>
            <button type="button" className="tl-btn tl-btn-crimson" disabled={!script || !nameOk || busy} onClick={create}>
              以剧作家身份建房
            </button>
          </div>
        </section>

        <section className="tl-panel tl-lobby-join" aria-label="加入房间">
          <div className="tl-panel-title">
            <span className="tl-kicker">JOIN INVESTIGATION</span>
            <h2>加入调查</h2>
          </div>
          <form
            className="tl-join-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (parsedJoin) join(parsedJoin);
            }}
          >
            <input
              value={joinCode}
              placeholder="房间码或邀请链接"
              onChange={(event) => setJoinCode(event.target.value)}
              className={inviteRoom ? 'is-invited' : ''}
            />
            <button type="submit" className="tl-btn tl-btn-primary" disabled={!parsedJoin || !nameOk || busy}>加入</button>
          </form>
          {inviteRoom && <p className="tl-invite-hint">已识别邀请：房间 <b>{inviteRoom}</b>，填写代号后加入。</p>}
          {!nameOk && <p className="tl-muted">请先在右上角填写代号。</p>}

          <div className="tl-room-list">
            <div className="tl-room-list-head">
              <span>公开房间</span>
              <span className="tl-muted">{rooms.length} 间</span>
            </div>
            {rooms.length === 0 && <div className="tl-empty">暂无进行中的房间，建立一个吧。</div>}
            {rooms.map((room) => (
              <div key={room.roomId} className="tl-room-row">
                <div className="tl-room-main">
                  <span className="tl-room-code">{room.roomId}</span>
                  <span className="tl-room-title">{room.scriptTitleZh}</span>
                  <span className="tl-muted">
                    {room.hostDisplayName} · {MODE_LABELS[room.mode]} · {room.seatedCount}/{room.playerCount} 席
                  </span>
                </div>
                <span className={`tl-room-status is-${room.status}`}>{STATUS_LABEL[room.status]}</span>
                <div className="tl-room-actions">
                  {room.status === 'lobby' && room.seatedCount < room.playerCount && (
                    <button type="button" className="tl-btn tl-btn-small" disabled={!nameOk || busy} onClick={() => join(room.roomId)}>入座</button>
                  )}
                  <button type="button" className="tl-btn tl-btn-small tl-btn-ghost" disabled={!nameOk || busy} onClick={() => join(room.roomId, true)}>观战</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
      <footer className="tl-lobby-foot">
        <span>剧作家知晓一切，主角只记得轮回。</span>
        <span className="tl-muted">单端口联机 · 视角裁剪由服务端执行</span>
      </footer>
    </div>
  );
}

function OptionGroup({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div className="tl-option-group">
      <span className="tl-option-label">{label}</span>
      <div className="tl-chip-row">{children}</div>
    </div>
  );
}

export function Chip({ active, onClick, children, title, disabled }: {
  readonly active?: boolean;
  readonly onClick?: () => void;
  readonly children: ReactNode;
  readonly title?: string;
  readonly disabled?: boolean;
}) {
  return (
    <button type="button" className={`tl-chip ${active ? 'is-active' : ''}`} onClick={onClick} title={title} disabled={disabled} aria-pressed={active}>
      {children}
    </button>
  );
}
