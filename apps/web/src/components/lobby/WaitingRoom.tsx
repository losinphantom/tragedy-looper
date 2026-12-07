import type { ViewerSeatId } from '@tragedy-looper/shared';
import { MODE_LABELS, SEAT_LABELS, TABLE_TALK_LABELS } from '../../lib/labels';
import { buildInviteLink } from '../../lib/session-store';
import { lobbyBlockers, lobbySeats } from '../../lib/table-derive';
import { useClient, useClientState } from '../../net/use-client';
import { useScriptInfo } from '../../lib/use-scripts';
import { copyText } from '../ui/clipboard';

const SEAT_TAGLINE: Partial<Record<ViewerSeatId, string>> = {
  mastermind: '掌握机密剧本，暗中推动惨剧',
  protagonist_1: '轮回的记忆者，首任领袖',
  protagonist_2: '与同伴并肩改写命运',
  protagonist_3: '与同伴并肩改写命运',
};

export function WaitingRoom() {
  const client = useClient();
  const { room, session, status } = useClientState();
  const script = useScriptInfo(room?.config.scriptId);
  if (!room || !session) {
    return (
      <div className="tl-fullscreen-notice">
        <div className="tl-notice-card"><span className="tl-spinner-text">正在进入房间…</span></div>
      </div>
    );
  }
  const seats = lobbySeats(room);
  const blockers = lobbyBlockers(room);
  const me = room.members.find((member) => member.memberId === session.memberId);
  const spectators = room.members.filter((member) => member.seat === 'spectator');
  const invite = buildInviteLink(location.origin, room.roomId);
  const started = room.started;

  return (
    <div className="tl-waiting">
      <div className="tl-lobby-veil" aria-hidden />
      <header className="tl-waiting-head">
        <div className="tl-brand">
          <span className="tl-brand-mark">惨</span>
          <div>
            <strong>{script?.titleZh ?? '惨剧轮回'}</strong>
            <span className="tl-brand-sub">
              #{script?.number ?? '?'} · {MODE_LABELS[room.config.mode]} · {room.config.playerCount} 人 · {TABLE_TALK_LABELS[room.config.tableTalk]}
              {room.config.loopCountOverride ? ` · ${room.config.loopCountOverride} 轮回` : ''}
            </span>
          </div>
        </div>
        <div className="tl-room-code-box">
          <span className="tl-kicker">ROOM</span>
          <strong className="tl-room-code-big">{room.roomId}</strong>
          <button type="button" className="tl-btn tl-btn-small" onClick={() => void copyText(room.roomId).then((ok) => client.toast(ok ? '房间码已复制' : '复制失败，请手动选择', ok ? 'success' : 'warn'))}>复制房间码</button>
          <button type="button" className="tl-btn tl-btn-small" onClick={() => void copyText(invite).then((ok) => client.toast(ok ? '邀请链接已复制' : '复制失败，请手动选择', ok ? 'success' : 'warn'))}>复制邀请链接</button>
        </div>
        <div className="tl-row-gap">
          <ConnectionPill status={status} />
          <button type="button" className="tl-btn tl-btn-ghost" onClick={() => client.leave()}>离开房间</button>
        </div>
      </header>

      <main className="tl-seat-stage">
        {seats.map((entry) => {
          const mine = entry.member?.memberId === session.memberId;
          const canTake = !started && entry.status === 'empty';
          const tone = entry.seat === 'mastermind' ? 'crimson' : 'cyan';
          return (
            <article key={entry.seat} className={`tl-seat-card tone-${tone} ${mine ? 'is-mine' : ''} is-${entry.status}`}>
              <div className="tl-seat-sigil">{entry.seat === 'mastermind' ? '剧' : SEAT_LABELS[entry.seat].slice(-1)}</div>
              <div className="tl-seat-body">
                <span className="tl-kicker">{entry.seat === 'mastermind' ? 'MASTERMIND' : 'PROTAGONIST'}</span>
                <h3>{SEAT_LABELS[entry.seat]}</h3>
                <p className="tl-muted">{SEAT_TAGLINE[entry.seat]}</p>
                <div className="tl-seat-occupant">
                  {entry.member ? (
                    <>
                      <span className={`tl-dot ${entry.member.online ? 'is-online' : ''}`} />
                      <strong>{entry.member.displayName}</strong>
                      {entry.member.isHost && <span className="tl-tag">房主</span>}
                      {mine && <span className="tl-tag tl-tag-cyan">你</span>}
                    </>
                  ) : <span className="tl-muted">空席</span>}
                </div>
              </div>
              <div className="tl-seat-foot">
                {entry.status === 'ready' && <span className="tl-ready-stamp">已准备</span>}
                {entry.status === 'not_ready' && <span className="tl-wait-stamp">未准备</span>}
                {entry.status === 'offline' && <span className="tl-wait-stamp">离线</span>}
                {canTake && (
                  <button type="button" className="tl-btn tl-btn-small" onClick={() => client.switchSeat(entry.seat)}>坐到这里</button>
                )}
                {mine && !started && (
                  <button
                    type="button"
                    className={`tl-btn tl-btn-small ${me?.ready ? '' : 'tl-btn-primary'}`}
                    onClick={() => client.setReady(!me?.ready)}
                  >
                    {me?.ready ? '取消准备' : '准备'}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </main>

      <section className="tl-waiting-foot">
        <div className="tl-spectators">
          <span className="tl-option-label">观战席</span>
          {spectators.length === 0 && <span className="tl-muted">暂无</span>}
          {spectators.map((member) => (
            <span key={member.memberId} className="tl-tag">
              <span className={`tl-dot ${member.online ? 'is-online' : ''}`} /> {member.displayName}
            </span>
          ))}
          {me?.seat !== 'spectator' && !started && (
            <button type="button" className="tl-btn tl-btn-small tl-btn-ghost" onClick={() => client.switchSeat('spectator')}>改为观战</button>
          )}
        </div>
        <div className="tl-start-box">
          {started ? (
            <span className="tl-spinner-text">对局已开始，正在同步盘面…</span>
          ) : blockers.length > 0 ? (
            <ul className="tl-blockers">{blockers.map((text) => <li key={text}>{text}</li>)}</ul>
          ) : (
            <span className="tl-ready-all">全员就绪，等待房主开局</span>
          )}
          {session.isHost && !started && (
            <button type="button" className="tl-btn tl-btn-crimson" disabled={blockers.length > 0} onClick={() => client.startMatch()}>
              开始轮回
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

export function ConnectionPill({ status }: { readonly status: string }) {
  const label = status === 'open' ? '已连接' : status === 'reconnecting' ? '重连中' : status === 'connecting' ? '连接中' : '已断开';
  return <span className={`tl-conn is-${status}`}><span className="tl-dot" />{label}</span>;
}
