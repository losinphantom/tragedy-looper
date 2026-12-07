import type { IncidentDef, PlotDef, RoleDef } from '@tragedy-looper/content';
import { INCIDENT_OUTCOME_LABELS } from '../../lib/labels';
import {
  plotHasLossCondition, plotTimings, requirementLabel, roleBadges, roleCapLabel, timingLabel,
} from '../../lib/rule-sheet';
import type { IncidentScheduleRow } from '../../lib/table-derive';

/** 剧情条目正文：必含身份、触发时机、全部规则（含败北条件） */
export function PlotDetails({ plot }: { readonly plot: PlotDef }) {
  return (
    <>
      <div className="tl-rule-tags">
        {plot.requiredRoles.length > 0
          ? plot.requiredRoles.map((req) => <span key={req.roleId} className="tl-rule-tag is-role">{requirementLabel(req)}</span>)
          : <span className="tl-rule-tag is-muted">无必含身份</span>}
        {plotTimings(plot).map((timing) => <span key={timing} className="tl-rule-tag is-timing">{timing}</span>)}
        {plotHasLossCondition(plot) && <span className="tl-rule-tag is-loss">含败北条件</span>}
      </div>
      {plot.rules.length > 0 ? (
        <ul className="tl-rule-lines">
          {plot.rules.map((rule) => (
            <li key={rule.id} className={rule.lossKind ? 'is-loss' : ''}>
              <span className="tl-rule-when">
                {timingLabel(rule.timing, rule.mandatory)}
                {rule.timesPerLoop ? ` · 每轮回 ${rule.timesPerLoop} 次` : ''}
                {rule.lossKind ? ' · 败北' : ''}
              </span>
              <p>{rule.descriptionZh}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="tl-rule-empty">无额外剧情规则：威胁完全来自上列身份的能力。</p>
      )}
    </>
  );
}

/** 身份条目正文：人数上限、友好无视 / 不死徽章、全部能力 */
export function RoleDetails({ role }: { readonly role: RoleDef }) {
  const badges = roleBadges(role);
  return (
    <>
      <div className="tl-rule-tags">
        <span className={`tl-rule-tag ${role.maxPerScript === null ? 'is-muted' : 'is-cap'}`}>{roleCapLabel(role)}</span>
        {badges.map((badge) => <span key={badge} className={`tl-rule-tag ${badge === '不死' ? 'is-immortal' : 'is-refusal'}`}>{badge}</span>)}
      </div>
      {role.abilities.length > 0 ? (
        <ul className="tl-rule-lines">
          {role.abilities.map((ability) => (
            <li key={ability.id} className={ability.lossKind ? 'is-loss' : ''}>
              <span className="tl-rule-when">{timingLabel(ability.timing, ability.mandatory)}{ability.lossKind ? ' · 败北' : ''}</span>
              <p>{ability.descriptionZh}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="tl-rule-empty">{role.id === 'person' ? '没有任何身份能力。' : '没有主动能力，只有上方的特性徽章。'}</p>
      )}
    </>
  );
}

export function ScheduleBadges({ rows }: { readonly rows: readonly IncidentScheduleRow[] | undefined }) {
  if (!rows || rows.length === 0) return null;
  return (
    <span className="tl-rule-schedule">
      {rows.map((row) => (
        <span
          key={row.day}
          className={`tl-rule-day ${row.isToday ? 'is-today' : ''} ${row.outcome ? `is-${row.outcome}` : ''}`}
          title={`第 ${row.day} 天${row.outcome ? ` · ${INCIDENT_OUTCOME_LABELS[row.outcome]}` : row.isToday ? ' · 今天' : ' · 待发生'}`}
        >
          D{row.day}
          <small>{row.outcome ? INCIDENT_OUTCOME_LABELS[row.outcome] : row.isToday ? '今天' : '待发生'}</small>
        </span>
      ))}
    </span>
  );
}

export function IncidentDetails({ incident }: { readonly incident: IncidentDef }) {
  return (
    <>
      {(incident.directLossKind || incident.requiresTargetSelection) && (
        <div className="tl-rule-tags">
          {incident.directLossKind && <span className="tl-rule-tag is-loss">可直接致败</span>}
          {incident.requiresTargetSelection && <span className="tl-rule-tag is-timing">剧作家选择目标</span>}
        </div>
      )}
      <p className="tl-rule-text">{incident.descriptionZh}</p>
    </>
  );
}
