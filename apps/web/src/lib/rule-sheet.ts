/**
 * 剧集规则表数据派生：只读取公开静态目录（剧集 / 剧情 / 身份 / 事件），
 * 严禁触碰官方剧本真值目录；本局日程只来自 view.publicScript。
 */
import {
  INCIDENT_BY_ID, PLOT_BY_ID, ROLE_BY_ID, TRAGEDY_SET_BY_ID,
  type IncidentDef, type PlotDef, type PlotRoleRequirement, type RoleDef, type TragedySetDef,
} from '@tragedy-looper/content';
import { DAY_PHASES, type AbilityTiming, type IncidentId, type PlotId, type RoleId, type TragedySetId } from '@tragedy-looper/shared';
import { PHASE_LABELS, REFUSAL_LABELS, TIMING_LABELS, TRAIT_LABELS } from './labels';
import type { IncidentScheduleRow } from './table-derive';

export interface RuleSheetData {
  readonly set: TragedySetDef;
  readonly mainPlots: readonly PlotDef[];
  readonly subplots: readonly PlotDef[];
  readonly roles: readonly RoleDef[];
  readonly incidents: readonly IncidentDef[];
}

export type RuleSection = 'all' | 'plots' | 'roles' | 'incidents' | 'flow';

export const RULE_SECTION_LABELS: Readonly<Record<RuleSection, string>> = {
  all: '全览',
  plots: '主线与支线',
  roles: '身份',
  incidents: '事件',
  flow: '流程速查',
};

/** 规则表中可被点名定位的条目（用于从笔记 / 提示跳转并高亮） */
export type RuleAnchor =
  | { readonly kind: 'plot'; readonly id: PlotId }
  | { readonly kind: 'role'; readonly id: RoleId }
  | { readonly kind: 'incident'; readonly id: IncidentId };

export const anchorKey = (anchor: RuleAnchor): string => `${anchor.kind}:${anchor.id}`;

export function anchorSection(anchor: RuleAnchor): RuleSection {
  return anchor.kind === 'plot' ? 'plots' : anchor.kind === 'role' ? 'roles' : 'incidents';
}

const defined = <T,>(value: T | undefined): value is T => value !== undefined;

export function ruleSheetData(setId: TragedySetId): RuleSheetData | undefined {
  const set = TRAGEDY_SET_BY_ID[setId];
  if (!set) return undefined;
  return {
    set,
    mainPlots: set.mainPlotIds.map((id) => PLOT_BY_ID[id]).filter(defined),
    subplots: set.subplotIds.map((id) => PLOT_BY_ID[id]).filter(defined),
    roles: set.roleIds.map((id) => ROLE_BY_ID[id]).filter(defined),
    incidents: set.incidentIds.map((id) => INCIDENT_BY_ID[id]).filter(defined),
  };
}

/** 人数上限：null 表示无跨剧情上限 */
export function roleCapLabel(role: RoleDef): string {
  return role.maxPerScript === null ? '不限' : `上限 ${role.maxPerScript}`;
}

export function roleBadges(role: RoleDef): readonly string[] {
  const refusal = REFUSAL_LABELS[role.goodwillRefusal];
  return [refusal, role.immortal ? '不死' : undefined].filter(defined);
}

/** 剧情必含身份标签，如「关键人物 ×1（少女）」「顽固分子 ×0~2」 */
export function requirementLabel(req: PlotRoleRequirement): string {
  const name = ROLE_BY_ID[req.roleId]?.nameZh ?? req.roleId;
  const count = req.min === req.max ? `×${req.min}` : `×${req.min}~${req.max}`;
  return `${name} ${count}${req.requiredTrait ? `（${TRAIT_LABELS[req.requiredTrait]}）` : ''}`;
}

export function timingLabel(timing: AbilityTiming, mandatory: boolean): string {
  return `${TIMING_LABELS[timing]} · ${mandatory ? '强制' : '可选'}`;
}

/** 剧情规则出现的全部触发时机（去重，保持原顺序） */
export function plotTimings(plot: PlotDef): readonly string[] {
  return [...new Set(plot.rules.map((rule) => TIMING_LABELS[rule.timing]))];
}

export function plotHasLossCondition(plot: PlotDef): boolean {
  return plot.rules.some((rule) => rule.lossKind !== undefined);
}

/** 按事件归并本局日程（同一事件可能排在多天） */
export function scheduleByIncident(rows: readonly IncidentScheduleRow[]): ReadonlyMap<IncidentId, readonly IncidentScheduleRow[]> {
  const map = new Map<IncidentId, IncidentScheduleRow[]>();
  for (const row of rows) {
    const list = map.get(row.incidentId) ?? [];
    list.push(row);
    map.set(row.incidentId, list);
  }
  return map;
}

/** 本局日程中出现的事件排在前面，其余保持剧集原顺序 */
export function sortIncidentsBySchedule(incidents: readonly IncidentDef[], schedule: ReadonlyMap<IncidentId, unknown>): readonly IncidentDef[] {
  return [...incidents].sort((a, b) => Number(schedule.has(b.id)) - Number(schedule.has(a.id)));
}

export const DAILY_STEPS: readonly string[] = DAY_PHASES.map((phase) => PHASE_LABELS[phase].full);

export const RESOLUTION_ORDER: readonly { readonly step: string; readonly detail: string }[] = [
  { step: '移动禁止', detail: '先取消同一目标上的全部移动牌' },
  { step: '移动合成', detail: '横 + 纵 = 斜，同向不叠加；落点是禁入区则整次移动取消' },
  { step: '其他禁止', detail: '阴谋 / 不安 / 友好禁止只抵消同类行动牌' },
  { step: '效果牌', detail: '其余 +1 / -1 / +2 等效果同时生效' },
];

export const COMMON_REMINDERS: readonly string[] = [
  '同一角色的不安 +1 永远先于 -1 结算（0 不安时 +1 再 -1 = 0）。',
  '同一天全场出现 ≥ 2 张「阴谋禁止」时，全部互相抵消失效。',
  '剧作家每个目标至多 1 张牌；主角之间不可叠放，但可叠在剧作家的牌上。',
  '打在地点上的非阴谋牌合法但无效果（虚张声势）。',
  '同一时机的能力：强制先于可选；冲突时由剧作家决定顺序。',
  '事件当天犯人存活且不安 ≥ 不安上限才会发生，否则「未发生」。',
];

export const INCIDENT_TRIGGER_NOTE = '触发条件：事件当天，犯人存活且不安 ≥ 其不安上限时发生；犯人身份对主角保密。';
