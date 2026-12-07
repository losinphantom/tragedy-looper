import { useState } from 'react';
import { PHASE_LABELS } from '../../lib/labels';
import { groupAuditLog } from '../../lib/table-derive';
import type { AuditEntry } from '../../lib/types';
import { useTable } from '../table/table-context';

type Filter = 'all' | 'public' | 'private' | 'gm';

const KIND_ICON: Record<AuditEntry['kind'], string> = {
  system: '·',
  announcement: '◉',
  action: '▣',
  ability: '✦',
  incident: '⚠',
  loop: '⟲',
  gm_override: '⚙',
  manual: '✎',
};

/** 跨轮回时间轴：按轮回与天数折叠分组 */
export function Timeline() {
  const { view, isMastermind } = useTable();
  const [filter, setFilter] = useState<Filter>('all');
  const entries = view.auditLog.filter((entry) => {
    switch (filter) {
      case 'all': return true;
      case 'public': return entry.visibility === 'public';
      case 'private': return entry.visibility === 'mastermind_only';
      case 'gm': return entry.kind === 'gm_override' || entry.kind === 'manual';
    }
  });
  const groups = groupAuditLog(entries);
  const currentLoop = view.loopState.currentLoop;
  const currentDay = view.dayState.currentDay;

  return (
    <div className="tl-timeline">
      <div className="tl-seg is-small">
        <button type="button" className={filter === 'all' ? 'is-active' : ''} onClick={() => setFilter('all')}>全部</button>
        <button type="button" className={filter === 'public' ? 'is-active' : ''} onClick={() => setFilter('public')}>公开播报</button>
        {isMastermind && <button type="button" className={filter === 'private' ? 'is-active' : ''} onClick={() => setFilter('private')}>私有因果</button>}
        <button type="button" className={filter === 'gm' ? 'is-active' : ''} onClick={() => setFilter('gm')}>修正审计</button>
      </div>
      <div className="tl-timeline-scroll">
        {groups.length === 0 && <p className="tl-muted">暂无记录。</p>}
        {groups.map((loop) => (
          <details key={loop.loop} className="tl-tl-loop" open={loop.loop === currentLoop}>
            <summary>第 {loop.loop} 轮回 <small>{loop.days.reduce((n, d) => n + d.entries.length, 0)} 条</small></summary>
            {loop.days.map((day) => (
              <details key={day.day} className="tl-tl-day" open={loop.loop === currentLoop && day.day >= currentDay - 1}>
                <summary>第 {day.day} 天 <small>{day.entries.length}</small></summary>
                <ol>
                  {day.entries.map((entry) => (
                    <li key={entry.seq} className={`tl-log kind-${entry.kind} ${entry.visibility === 'mastermind_only' ? 'is-private' : ''}`}>
                      <span className="tl-log-icon" aria-hidden>{KIND_ICON[entry.kind]}</span>
                      <span className="tl-log-text">{entry.message}</span>
                      <span className="tl-log-meta">
                        {PHASE_LABELS[entry.phase].short}
                        {entry.visibility === 'mastermind_only' && <b> · 私密</b>}
                        {entry.kind === 'gm_override' && <b> · GM</b>}
                      </span>
                    </li>
                  ))}
                </ol>
              </details>
            ))}
          </details>
        ))}
      </div>
    </div>
  );
}
