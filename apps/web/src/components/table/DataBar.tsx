import { useState } from 'react';
import { DAY_PHASES } from '@tragedy-looper/shared';
import { incidentName, tokenImage } from '../../lib/catalog';
import { INCIDENT_OUTCOME_LABELS, MODE_LABELS, PHASE_LABELS, SEAT_LABELS } from '../../lib/labels';
import { buildInviteLink } from '../../lib/session-store';
import { incidentSchedule, phaseIndex, turnStatus } from '../../lib/table-derive';
import { useClientState } from '../../net/use-client';
import { useScriptInfo } from '../../lib/use-scripts';
import { copyText } from '../ui/clipboard';
import { ConnectionPill } from '../lobby/WaitingRoom';
import { useTable } from './table-context';

export function DataBar() {
  const { view, client, room, ruleSheet, openRuleSheet, closeRuleSheet } = useTable();
  const { status } = useClientState();
  const script = useScriptInfo(view.publicScript.scriptId);
  const [menuOpen, setMenuOpen] = useState(false);
  const { loopState, dayState } = view;
  const schedule = incidentSchedule(view);
  const byDay = new Map(schedule.map((row) => [row.day, row]));
  const current = phaseIndex(dayState.phase);
  const turn = turnStatus(view);
  const playing = loopState.status === 'playing';
  const modeLabel = view.gmOverrideEnabled ? 'GM OVERRIDE' : MODE_LABELS[view.mode];

  return (
    <header className="tl-databar">
      <div className="tl-db-brand" title={script ? `${script.titleZh} · ${script.titleEn}` : undefined}>
        <span className="tl-brand-mark">惨</span>
        <span className="tl-db-script">{script ? `#${script.number} ${script.titleZh}` : '惨剧轮回'}</span>
      </div>

      <div className="tl-db-counter" title="当前轮回">
        <img src={tokenImage('loop')} alt="" />
        <span className="tl-db-label">LOOP</span>
        <strong>{loopState.currentLoop}<small>/{loopState.maxLoops}</small></strong>
      </div>

      <div className="tl-db-days" aria-label="天数与事件日程">
        <span className="tl-db-label">DAY</span>
        {Array.from({ length: loopState.daysPerLoop }, (_, i) => i + 1).map((day) => {
          const incident = byDay.get(day);
          const isToday = day === dayState.currentDay && playing;
          const outcome = incident?.outcome;
          const title = incident
            ? `第 ${day} 天 · ${incidentName(incident.incidentId)}${outcome ? ` · ${INCIDENT_OUTCOME_LABELS[outcome]}` : ' · 待发生'}`
            : `第 ${day} 天`;
          return (
            <span
              key={day}
              className={`tl-day-cell ${isToday ? 'is-today' : ''} ${day < dayState.currentDay ? 'is-past' : ''} ${incident ? 'has-incident' : ''} ${outcome ? `is-${outcome}` : ''}`}
              title={title}
            >
              {day}
              {incident && <i className="tl-day-flag">{outcome === 'resolved' ? '✸' : outcome === 'occurred_no_effect' ? '◐' : outcome === 'not_triggered' ? '○' : '!'}</i>}
            </span>
          );
        })}
      </div>

      <div className="tl-db-phases" aria-label="每日阶段">
        <div className="tl-phase-track">
          {DAY_PHASES.map((phase, index) => (
            <span
              key={phase}
              className={`tl-phase-seg ${index < current ? 'is-done' : ''} ${index === current ? 'is-current' : ''}`}
              title={PHASE_LABELS[phase].full}
            />
          ))}
        </div>
        <span className="tl-phase-name">{playing ? PHASE_LABELS[dayState.phase].full : '—'}</span>
      </div>

      <div className={`tl-db-turn ${turn.mine ? 'is-mine' : ''}`} title={turn.text}>
        {turn.mine && <span className="tl-turn-flag">轮到你</span>}
        <span className="tl-turn-text">{turn.text}</span>
      </div>

      <button
        type="button"
        className={`tl-rule-btn ${ruleSheet ? 'is-open' : ''}`}
        onClick={() => (ruleSheet ? closeRuleSheet() : openRuleSheet())}
        title="剧集规则表：主线 / 支线 / 身份 / 事件（快捷键 R）"
        aria-pressed={ruleSheet !== undefined}
      >
        <span aria-hidden>📜</span>规则表<kbd>R</kbd>
      </button>

      <div className="tl-db-badges">
        <span className="tl-leader-badge" title="当日领袖">♛ {SEAT_LABELS[dayState.leaderSeat]}</span>
        <span className={`tl-mode-badge ${view.gmOverrideEnabled ? 'is-gm' : `is-${view.mode}`}`}>{modeLabel}</span>
        <span className={`tl-seat-badge seat-${view.viewerSeat}`}>{SEAT_LABELS[view.viewerSeat]}</span>
        <ConnectionPill status={status} />
        <div className="tl-db-menu">
          <button type="button" className="tl-btn tl-btn-small tl-btn-ghost" onClick={() => setMenuOpen((open) => !open)} aria-expanded={menuOpen}>
            {room.roomId} ▾
          </button>
          {menuOpen && (
            <div className="tl-menu" onMouseLeave={() => setMenuOpen(false)}>
              <button type="button" onClick={() => void copyText(room.roomId).then((ok) => { client.toast(ok ? '房间码已复制' : '复制失败', ok ? 'success' : 'warn'); setMenuOpen(false); })}>复制房间码</button>
              <button type="button" onClick={() => void copyText(buildInviteLink(location.origin, room.roomId)).then((ok) => { client.toast(ok ? '邀请链接已复制（开局后新成员仅可观战）' : '复制失败', ok ? 'success' : 'warn'); setMenuOpen(false); })}>复制观战邀请链接</button>
              <button type="button" onClick={() => { setMenuOpen(false); client.requestSnapshot(); }}>重新同步盘面</button>
              <button type="button" onClick={() => client.disconnectLocal()} title="保留座位约 10 分钟，可刷新或回来重连">暂离（保留座位）回大厅</button>
              <button type="button" className="is-danger" onClick={() => { if (confirm('确定离开房间？你的座位凭据将失效。')) client.leave(); }}>离开房间</button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
