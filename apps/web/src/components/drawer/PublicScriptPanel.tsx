import { characterImage, characterName, incidentDef, incidentName, roleName, tragedySet } from '../../lib/catalog';
import { INCIDENT_OUTCOME_LABELS, LOCATION_NAMES } from '../../lib/labels';
import { incidentSchedule } from '../../lib/table-derive';
import { useScriptInfo } from '../../lib/use-scripts';
import { useTable } from '../table/table-context';

/** 公开剧本卡：所有视角都能看到的信息（剧集、事件日程、出场角色、已公开信息） */
export function PublicScriptPanel() {
  const { view } = useTable();
  const script = useScriptInfo(view.publicScript.scriptId);
  const set = tragedySet(view.publicScript.tragedySetId);
  const rows = incidentSchedule(view);
  const revealed = Object.entries(view.loopState.revealedRoles);
  const culprits = Object.entries(view.loopState.revealedIncidentCulprits);
  return (
    <div className="tl-public-script">
      <section className="tl-console-sec">
        <span className="tl-kicker">PUBLIC SCRIPT CARD</span>
        <h3>{script ? `#${script.number} ${script.titleZh}` : view.publicScript.scriptId}</h3>
        <p className="tl-muted">
          {set?.nameZh}（{set?.nameEn}）· {view.publicScript.maxLoops} 轮回 × {view.publicScript.daysPerLoop} 天 ·
          {view.publicScript.allowFinalGuess ? ' 启用最终推理' : ' 禁用最终推理'}
          {view.publicScript.bossTurf ? ` · 大人物领地：${LOCATION_NAMES[view.publicScript.bossTurf]}` : ''}
        </p>
        {view.publicScript.specialRules.length > 0 && (
          <ul className="tl-special-rules">{view.publicScript.specialRules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
        )}
      </section>
      <section className="tl-console-sec">
        <h4>事件日程</h4>
        <ul className="tl-incident-list">
          {rows.map((row) => (
            <li key={row.day} className={`tl-incident-row ${row.isToday ? 'is-today' : ''} ${row.outcome ? `is-${row.outcome}` : ''}`}>
              <div className="tl-incident-day">D{row.day}</div>
              <div className="tl-incident-main">
                <strong>{incidentName(row.incidentId)}</strong>
                <span className="tl-muted">{incidentDef(row.incidentId)?.descriptionZh}</span>
              </div>
              <div className="tl-incident-state">
                {row.outcome ? <span className={`tl-inc-pill is-${row.outcome}`}>{INCIDENT_OUTCOME_LABELS[row.outcome]}</span> : <span className="tl-muted">待发生</span>}
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section className="tl-console-sec">
        <h4>出场角色</h4>
        <div className="tl-cast-grid">
          {view.publicScript.castCharacterIds.map((cid) => (
            <span key={cid} className="tl-cast-chip"><img src={characterImage(cid)} alt="" />{characterName(cid)}</span>
          ))}
        </div>
      </section>
      {(revealed.length > 0 || culprits.length > 0 || view.loopState.revealedSubplots.length > 0) && (
        <section className="tl-console-sec">
          <h4>已公开情报</h4>
          <ul className="tl-special-rules">
            {revealed.map(([cid, rid]) => <li key={cid}>{characterName(cid as never)} 的身份为「{roleName(rid)}」</li>)}
            {culprits.map(([day, cid]) => <li key={day}>第 {day} 天事件犯人：{characterName(cid)}</li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
