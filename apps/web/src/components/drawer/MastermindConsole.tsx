import { useState } from 'react';
import type { CharacterId, IncidentOutcome, PlotId, RoleId } from '@tragedy-looper/shared';
import {
  characterDef, characterImage, characterName, incidentDef, incidentName, plotDef, plotName, roleDef, roleName, tragedySet,
} from '../../lib/catalog';
import { INCIDENT_OUTCOME_LABELS, LOCATION_NAMES } from '../../lib/labels';
import { incidentSchedule, isPanicked, spoilerTerms } from '../../lib/table-derive';
import { useScriptInfo } from '../../lib/use-scripts';
import { useTable } from '../table/table-context';

/** 剧作家默认页签：机密剧本控制台（仅在快照存在 secretScenario 时渲染） */
export function MastermindConsole() {
  const { view } = useTable();
  const secret = view.secretScenario;
  const script = useScriptInfo(view.publicScript.scriptId);
  if (!secret) return <p className="tl-muted">机密剧本仅对剧作家可见。</p>;
  const set = tragedySet(secret.tragedySetId);

  return (
    <div className="tl-console">
      <section className="tl-console-sec tl-console-hero">
        <span className="tl-kicker">CLASSIFIED · {set?.nameEn}</span>
        <h3>{script ? `#${script.number} ${script.titleZh}` : secret.scriptId}</h3>
        <PlotBlock label="主线" id={secret.mainPlotId} />
        {secret.subplotIds.map((id) => <PlotBlock key={id} label="支线" id={id} revealed={view.loopState.revealedSubplots.includes(id)} />)}
        {secret.specialRules.length > 0 && (
          <ul className="tl-special-rules">{secret.specialRules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
        )}
      </section>

      <GmControls />
      <IncidentWatch />
      <CastTable />
      <AnnounceDesk />
    </div>
  );
}

function PlotBlock({ label, id, revealed }: { readonly label: string; readonly id: PlotId; readonly revealed?: boolean }) {
  const def = plotDef(id);
  return (
    <details className="tl-plot-block">
      <summary>
        <span className="tl-tag tl-tag-red">{label}</span>
        <strong>{plotName(id)}</strong>
        {revealed && <span className="tl-tag">已公开</span>}
      </summary>
      <ul>{def?.rules.map((rule) => <li key={rule.id}>{rule.descriptionZh}</li>)}</ul>
    </details>
  );
}

function GmControls() {
  const { view, dispatch } = useTable();
  return (
    <section className="tl-console-sec">
      <div className="tl-console-title">
        <h4>主持控制</h4>
        {view.mode === 'auto' ? (
          <label className={`tl-switch ${view.gmOverrideEnabled ? 'is-on' : ''}`} title="开启后可拖拽角色、悬浮微调指示物与生死，所有修正公开记入审计日志">
            <input
              type="checkbox"
              checked={view.gmOverrideEnabled}
              onChange={(event) => dispatch({ type: 'toggle_gm_override', enabled: event.target.checked })}
            />
            <span className="tl-switch-track" />
            <span>GM Override</span>
          </label>
        ) : <span className="tl-tag">人工主持桌</span>}
      </div>
      <p className="tl-muted">
        {view.mode === 'manual' || view.gmOverrideEnabled
          ? '拖拽人物跨地点移动；点击或右键人物 / 地点阴谋角标打开悬浮微调条。'
          : '引擎正在自动裁定。遇到变体规则卡顿时可开启 GM Override 手动修正。'}
      </p>
      <div className="tl-decision-actions">
        <button type="button" className="tl-btn tl-btn-small" disabled={!view.canUndo} onClick={() => dispatch({ type: 'undo' })}>↶ 撤销上一步修正</button>
      </div>
    </section>
  );
}

function IncidentWatch() {
  const { view, dispatch } = useTable();
  const rows = incidentSchedule(view);
  const today = view.dayState.currentDay;
  const manual = view.mode === 'manual';
  return (
    <section className="tl-console-sec">
      <div className="tl-console-title"><h4>事件日程</h4><span className="tl-muted">第 {today} / {view.loopState.daysPerLoop} 天</span></div>
      {rows.length === 0 && <p className="tl-muted">本剧本没有预定事件。</p>}
      <ul className="tl-incident-list">
        {rows.map((row) => {
          const culprit = row.culpritId ? view.dayState.characters[row.culpritId] : undefined;
          const limit = row.culpritId ? characterDef(row.culpritId).paranoiaLimit : 0;
          const alive = culprit?.alive && culprit.onBoard;
          const armed = culprit && row.culpritId ? isPanicked(row.culpritId, culprit) : false;
          const daysLeft = row.day - today;
          let warn = '';
          if (!row.outcome && alive) {
            if (armed) warn = daysLeft === 0 ? '今日将触发' : '已达不安临界';
            else if (culprit && culprit.paranoia === limit - 1) warn = '差 1 点不安';
          }
          return (
            <li key={row.day} className={`tl-incident-row ${row.isToday ? 'is-today' : ''} ${row.outcome ? `is-${row.outcome}` : ''} ${warn ? 'is-warn' : ''}`}>
              <div className="tl-incident-day">D{row.day}</div>
              <div className="tl-incident-main">
                <strong title={incidentDef(row.incidentId)?.descriptionZh}>{incidentName(row.incidentId)}</strong>
                <span className="tl-muted">
                  犯人 {row.culpritId ? characterName(row.culpritId) : '?'}
                  {culprit && ` · 不安 ${culprit.paranoia}/${limit}`}
                  {culprit && !culprit.alive && ' · 已死亡'}
                  {culprit?.incidentSuppressedThisLoop && ' · 已压制'}
                </span>
              </div>
              <div className="tl-incident-state">
                {row.outcome ? <span className={`tl-inc-pill is-${row.outcome}`}>{INCIDENT_OUTCOME_LABELS[row.outcome]}</span>
                  : warn ? <span className="tl-inc-warn">{warn}</span>
                    : <span className="tl-muted">{daysLeft > 0 ? `${daysLeft} 天后` : daysLeft === 0 ? '今日' : '—'}</span>}
              </div>
              {manual && row.day <= today && (
                <div className="tl-chip-row tl-incident-manual">
                  {(['not_triggered', 'occurred_no_effect', 'resolved'] as IncidentOutcome[]).map((outcome) => (
                    <button key={outcome} type="button" className={`tl-chip ${row.outcome === outcome ? 'is-active' : ''}`} onClick={() => dispatch({ type: 'manual_set_incident_outcome', day: row.day, outcome })}>
                      {INCIDENT_OUTCOME_LABELS[outcome]}
                    </button>
                  ))}
                  {row.culpritId && view.loopState.revealedIncidentCulprits[row.day] === undefined && (
                    <button type="button" className="tl-chip" onClick={() => dispatch({ type: 'manual_reveal_info', revealIncidentCulprit: { day: row.day, culpritId: row.culpritId! } })}>公开犯人</button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function CastTable() {
  const { view } = useTable();
  const secret = view.secretScenario!;
  const culpritDays = new Map<CharacterId, number[]>();
  for (const inc of secret.scheduledIncidents) culpritDays.set(inc.culpritId, [...(culpritDays.get(inc.culpritId) ?? []), inc.day]);
  return (
    <section className="tl-console-sec">
      <div className="tl-console-title"><h4>全员真实身份</h4></div>
      <ul className="tl-cast-list">
        {secret.castCharacterIds.map((cid) => {
          const role = (secret.hiddenRolesByCharacter[cid] as RoleId | undefined) ?? 'person';
          const state = view.dayState.characters[cid];
          const revealed = view.loopState.revealedRoles[cid] !== undefined;
          const refusal = roleDef(role)?.goodwillRefusal;
          const days = culpritDays.get(cid);
          return (
            <li key={cid} className={`${role !== 'person' ? 'has-role' : ''} ${state && !state.alive ? 'is-dead' : ''}`}>
              <img src={characterImage(cid)} alt="" />
              <div>
                <strong>{characterName(cid)}</strong>
                <span className="tl-muted">
                  {state?.onBoard ? LOCATION_NAMES[state.location] : `第 ${secret.entersOnLoopByCharacter[cid] ?? 1} 轮入场`}
                  {state && ` · ✦${state.paranoia}/${characterDef(cid).paranoiaLimit} ♥${state.goodwill} ◆${state.intrigue}`}
                </span>
              </div>
              <div className="tl-cast-role">
                <span className={role === 'person' ? 'tl-muted' : 'tl-role-secret-text'}>{roleName(role)}</span>
                {refusal && refusal !== 'none' && <small title="友好拒绝">{refusal === 'mandatory' ? '必拒' : '可拒'}</small>}
                {days && <small className="tl-culprit-tag">犯人 D{days.join('/')}</small>}
                {revealed && <small>已公开</small>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const TEMPLATES = ['{角色} 增加了 1 点不安。', '{地点} 增加了 1 点阴谋。', '{角色} 死亡了。', '事件发生了，但没有产生效果。'];

function AnnounceDesk() {
  const { view, dispatch } = useTable();
  const [message, setMessage] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'mastermind_only'>('public');
  const secret = view.secretScenario!;
  const canSend = view.legalActions.includes('manual_log') || view.legalActions.includes('gm_override_announce');
  const set = tragedySet(secret.tragedySetId);
  const hits = visibility === 'public'
    ? spoilerTerms(message, set?.roleIds ?? [], [...(set?.mainPlotIds ?? []), ...(set?.subplotIds ?? [])])
    : [];
  const send = () => {
    const text = message.trim();
    if (!text) return;
    dispatch(view.mode === 'manual'
      ? { type: 'manual_log', visibility, message: text }
      : { type: 'gm_override_announce', visibility, message: text });
    setMessage('');
  };
  return (
    <section className="tl-console-sec">
      <div className="tl-console-title"><h4>防剧透播报台</h4><span className="tl-muted">R-10 只报结果不报来源</span></div>
      <div className="tl-chip-row">
        {TEMPLATES.map((template) => (
          <button key={template} type="button" className="tl-chip" onClick={() => setMessage(template)} disabled={!canSend}>{template.replace(/[{}]/g, '')}</button>
        ))}
      </div>
      <textarea
        className="tl-announce-input"
        value={message}
        maxLength={2000}
        disabled={!canSend}
        placeholder={canSend ? '播报内容，例如：巫女增加了 1 点阴谋。' : '人工桌或开启 GM Override 后可发布播报'}
        onChange={(event) => setMessage(event.target.value)}
      />
      {hits.length > 0 && (
        <p className="tl-spoiler-warn">⚠ 可能泄露来源：{hits.join('、')}。公开播报只应描述结果。</p>
      )}
      <div className="tl-decision-actions">
        <div className="tl-seg is-small">
          <button type="button" className={visibility === 'public' ? 'is-active' : ''} onClick={() => setVisibility('public')}>公开</button>
          <button type="button" className={visibility === 'mastermind_only' ? 'is-active' : ''} onClick={() => setVisibility('mastermind_only')}>私密记录</button>
        </div>
        <button type="button" className="tl-btn tl-btn-small tl-btn-crimson" disabled={!canSend || !message.trim() || hits.length > 0} onClick={send}>发布</button>
      </div>
    </section>
  );
}
