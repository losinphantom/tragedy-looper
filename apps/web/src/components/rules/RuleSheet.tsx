import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { IncidentDef, PlotDef, RoleDef } from '@tragedy-looper/content';
import type { CharacterId, RoleId } from '@tragedy-looper/shared';
import {
  COMMON_REMINDERS, DAILY_STEPS, INCIDENT_TRIGGER_NOTE, RESOLUTION_ORDER, RULE_SECTION_LABELS, anchorKey,
  ruleSheetData, scheduleByIncident, sortIncidentsBySchedule, type RuleAnchor, type RuleSection,
} from '../../lib/rule-sheet';
import { incidentSchedule } from '../../lib/table-derive';
import { useTable } from '../table/table-context';
import { IncidentDetails, PlotDetails, RoleDetails, ScheduleBadges } from './rule-parts';

const SECTIONS: readonly RuleSection[] = ['all', 'plots', 'roles', 'incidents', 'flow'];

/** 顶栏「规则表」大浮层：桌游折叠规则纸式的多栏全览 */
export function RuleSheetOverlay() {
  const { view, ruleSheet, openRuleSheet, closeRuleSheet, notes } = useTable();
  const data = ruleSheetData(view.publicScript.tragedySetId);
  if (!ruleSheet || !data) return null;
  const { set } = data;
  return (
    <div className="tl-rulesheet-backdrop" onClick={closeRuleSheet}>
      <section
        className="tl-rulesheet"
        role="dialog"
        aria-modal="true"
        aria-label="剧集规则表"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="tl-rulesheet-head">
          <div className="tl-rulesheet-title">
            <span className="tl-kicker">TRAGEDY SET REFERENCE SHEET</span>
            <h2>{set.nameZh}<small>{set.nameEn}</small></h2>
            <p className="tl-muted">
              主线 {set.mainPlotCount} 条 · 支线 {set.subplotCount} 条 · 最终推理{set.allowFinalGuess ? '启用' : '禁用'}
              {notes.enabled && (notes.editable
                ? ` · 点「排除」写入${notes.mode === 'shared' ? '共享笔记' : '本地草稿'}`
                : ' · 共享笔记只读')}
            </p>
          </div>
          <nav className="tl-rulesheet-tabs" aria-label="规则表分类">
            {SECTIONS.map((section) => (
              <button
                key={section}
                type="button"
                className={ruleSheet.section === section ? 'is-active' : ''}
                onClick={() => openRuleSheet({ section })}
              >
                {RULE_SECTION_LABELS[section]}
              </button>
            ))}
          </nav>
          <button type="button" className="tl-rulesheet-close" onClick={closeRuleSheet} title="关闭（Esc / R）">✕</button>
        </header>
        <div className="tl-rulesheet-body">
          <RuleSheetBody section={ruleSheet.section} {...(ruleSheet.focus ? { focus: ruleSheet.focus } : {})} variant="sheet" />
        </div>
        <footer className="tl-rulesheet-foot">按 <kbd>R</kbd> 开关规则表 · <kbd>Esc</kbd> 关闭</footer>
      </section>
    </div>
  );
}

/** 右侧抽屉「规则表」页签：紧凑折叠版，边看边出牌 */
export function RuleSheetPanel() {
  const { openRuleSheet } = useTable();
  const [section, setSection] = useState<RuleSection>('all');
  return (
    <div className="tl-rulepanel">
      <div className="tl-rulepanel-bar">
        <div className="tl-rulepanel-tabs">
          {SECTIONS.map((id) => (
            <button key={id} type="button" className={section === id ? 'is-active' : ''} onClick={() => setSection(id)}>
              {id === 'plots' ? '剧情' : RULE_SECTION_LABELS[id]}
            </button>
          ))}
        </div>
        <button type="button" className="tl-btn tl-btn-small tl-btn-ghost" onClick={() => openRuleSheet({ section })} title="打开大规则表（R）">展开大表</button>
      </div>
      <RuleSheetBody section={section} variant="panel" />
    </div>
  );
}

function RuleSheetBody({ section, focus, variant }: {
  readonly section: RuleSection;
  readonly focus?: RuleAnchor;
  readonly variant: 'sheet' | 'panel';
}) {
  const { view, notes } = useTable();
  const data = ruleSheetData(view.publicScript.tragedySetId);
  const schedule = useMemo(() => scheduleByIncident(incidentSchedule(view)), [view]);
  const rootRef = useRef<HTMLDivElement>(null);
  const [flash, setFlash] = useState<string>();

  // 跳转定位：滚动到目标条目并短暂高亮
  useEffect(() => {
    if (!focus) return;
    const key = anchorKey(focus);
    setFlash(key);
    const node = rootRef.current?.querySelector(`[data-anchor="${key}"]`);
    if (node instanceof HTMLDetailsElement) node.open = true;
    node?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const timer = setTimeout(() => setFlash(undefined), 2200);
    return () => clearTimeout(timer);
  }, [focus]);

  if (!data) return <p className="tl-muted">未找到当前剧集的规则表。</p>;
  const show = (id: RuleSection) => section === 'all' || section === id;
  const revealedRoleCounts = new Map<RoleId, number>();
  for (const roleId of Object.values(view.loopState.revealedRoles as Partial<Record<CharacterId, RoleId>>)) {
    if (roleId) revealedRoleCounts.set(roleId, (revealedRoleCounts.get(roleId) ?? 0) + 1);
  }
  const revealedSubplots = view.loopState.revealedSubplots;
  const excludedMain = notes.notes.excludedMainPlotIds;
  const excludedSub = notes.notes.excludedSubplotIds;
  const incidents = sortIncidentsBySchedule(data.incidents, schedule);

  const entryProps = (anchor: RuleAnchor) => ({ anchor, flash: flash === anchorKey(anchor), compact: variant === 'panel' });

  return (
    <div ref={rootRef} className={`tl-rules is-${variant} section-${section}`}>
      {show('plots') && (
        <div className="tl-rules-pair">
          <RuleGroup title="主线剧情" en="MAIN PLOTS" note={`本局恰好 ${data.set.mainPlotCount} 条`}>
            {data.mainPlots.map((plot) => (
              <PlotEntry
                key={plot.id}
                plot={plot}
                excluded={excludedMain.includes(plot.id)}
                revealed={false}
                onToggle={notes.enabled ? () => notes.togglePlot('main', plot.id) : undefined}
                editable={notes.editable}
                {...entryProps({ kind: 'plot', id: plot.id })}
              />
            ))}
          </RuleGroup>
          <RuleGroup title="支线剧情" en="SUBPLOTS" note={`本局 ${data.set.subplotCount} 条`}>
            {data.subplots.map((plot) => (
              <PlotEntry
                key={plot.id}
                plot={plot}
                excluded={excludedSub.includes(plot.id)}
                revealed={revealedSubplots.includes(plot.id)}
                onToggle={notes.enabled ? () => notes.togglePlot('sub', plot.id) : undefined}
                editable={notes.editable}
                {...entryProps({ kind: 'plot', id: plot.id })}
              />
            ))}
          </RuleGroup>
        </div>
      )}
      {show('roles') && (
        <RuleGroup title="身份一览" en="ROLES" note={`${data.roles.length} 种候选身份`} wide>
          {data.roles.map((role) => (
            <RoleEntry key={role.id} role={role} revealedCount={revealedRoleCounts.get(role.id) ?? 0} {...entryProps({ kind: 'role', id: role.id })} />
          ))}
        </RuleGroup>
      )}
      {show('incidents') && (
        <RuleGroup title="事件一览" en="INCIDENTS" note={INCIDENT_TRIGGER_NOTE} wide>
          {incidents.map((incident) => (
            <IncidentEntry key={incident.id} incident={incident} rows={schedule.get(incident.id)} {...entryProps({ kind: 'incident', id: incident.id })} />
          ))}
        </RuleGroup>
      )}
      {show('flow') && <FlowStrip />}
    </div>
  );
}

function RuleGroup({ title, en, note, wide = false, children }: {
  readonly title: string;
  readonly en: string;
  readonly note?: string;
  readonly wide?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <section className={`tl-rule-group ${wide ? 'is-wide' : ''}`}>
      <header className="tl-rule-group-head">
        <h3>{title}<small>{en}</small></h3>
        {note && <span className="tl-muted">{note}</span>}
      </header>
      <div className="tl-rule-grid">{children}</div>
    </section>
  );
}

/** 规则条目外壳：大表常开卡片，抽屉内为可折叠行 */
function EntryShell({ anchor, flash, compact, className, head, children }: {
  readonly anchor: RuleAnchor;
  readonly flash: boolean;
  readonly compact: boolean;
  readonly className: string;
  readonly head: ReactNode;
  readonly children: ReactNode;
}) {
  const classes = `tl-rule-entry ${className} ${flash ? 'is-flash' : ''}`;
  if (compact) {
    return (
      <details className={classes} data-anchor={anchorKey(anchor)}>
        <summary>{head}</summary>
        <div className="tl-rule-entry-body">{children}</div>
      </details>
    );
  }
  return (
    <article className={classes} data-anchor={anchorKey(anchor)}>
      <div className="tl-rule-entry-head">{head}</div>
      <div className="tl-rule-entry-body">{children}</div>
    </article>
  );
}

function PlotEntry({ plot, excluded, revealed, onToggle, editable, ...shell }: {
  readonly plot: PlotDef;
  readonly excluded: boolean;
  readonly revealed: boolean;
  readonly onToggle: (() => void) | undefined;
  readonly editable: boolean;
  readonly anchor: RuleAnchor;
  readonly flash: boolean;
  readonly compact: boolean;
}) {
  return (
    <EntryShell
      {...shell}
      className={`is-plot ${excluded ? 'is-excluded' : ''} ${revealed ? 'is-revealed' : ''}`}
      head={(
        <>
          <span className="tl-rule-name"><b>{plot.nameZh}</b><small>{plot.nameEn}</small></span>
          {revealed && <span className="tl-rule-flag is-revealed">已公开</span>}
          {onToggle && (
            <button
              type="button"
              className={`tl-rule-exclude ${excluded ? 'is-on' : ''}`}
              disabled={!editable}
              title={editable ? (excluded ? '取消排除（同步到推理笔记）' : '标记排除（同步到推理笔记）') : '共享笔记只读'}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onToggle();
              }}
            >
              {excluded ? '✕ 已排除' : '排除'}
            </button>
          )}
        </>
      )}
    >
      <PlotDetails plot={plot} />
    </EntryShell>
  );
}

function RoleEntry({ role, revealedCount, ...shell }: {
  readonly role: RoleDef;
  readonly revealedCount: number;
  readonly anchor: RuleAnchor;
  readonly flash: boolean;
  readonly compact: boolean;
}) {
  return (
    <EntryShell
      {...shell}
      className="is-role"
      head={(
        <>
          <span className="tl-rule-name"><b>{role.nameZh}</b><small>{role.nameEn}</small></span>
          {revealedCount > 0 && <span className="tl-rule-flag is-revealed">已公开 ×{revealedCount}</span>}
        </>
      )}
    >
      <RoleDetails role={role} />
    </EntryShell>
  );
}

function IncidentEntry({ incident, rows, ...shell }: {
  readonly incident: IncidentDef;
  readonly rows: Parameters<typeof ScheduleBadges>[0]['rows'];
  readonly anchor: RuleAnchor;
  readonly flash: boolean;
  readonly compact: boolean;
}) {
  return (
    <EntryShell
      {...shell}
      className={`is-incident ${rows ? 'is-scheduled' : ''}`}
      head={(
        <>
          <span className="tl-rule-name"><b>{incident.nameZh}</b><small>{incident.nameEn}</small></span>
          <ScheduleBadges rows={rows} />
        </>
      )}
    >
      <IncidentDetails incident={incident} />
    </EntryShell>
  );
}

function FlowStrip() {
  return (
    <section className="tl-rule-group is-wide is-flow">
      <header className="tl-rule-group-head">
        <h3>流程速查<small>QUICK REFERENCE</small></h3>
      </header>
      <div className="tl-flow">
        <div className="tl-flow-block">
          <h4>每日 9 步</h4>
          <ol className="tl-flow-steps">{DAILY_STEPS.map((step) => <li key={step}>{step}</li>)}</ol>
        </div>
        <div className="tl-flow-block">
          <h4>行动牌结算优先级</h4>
          <ol className="tl-flow-order">
            {RESOLUTION_ORDER.map((item, index) => (
              <li key={item.step}><b>{index + 1}. {item.step}</b><span>{item.detail}</span></li>
            ))}
          </ol>
        </div>
        <div className="tl-flow-block">
          <h4>共性规则提醒</h4>
          <ul className="tl-flow-notes">{COMMON_REMINDERS.map((note) => <li key={note}>{note}</li>)}</ul>
        </div>
      </div>
    </section>
  );
}
