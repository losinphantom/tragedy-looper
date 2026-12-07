import { createMatch, projectView } from '@tragedy-looper/engine';
import { PLOT_BY_ID, ROLE_BY_ID } from '@tragedy-looper/content';
import { describe, expect, it } from 'vitest';
import {
  RESOLUTION_ORDER, anchorKey, anchorSection, plotHasLossCondition, requirementLabel, roleBadges, roleCapLabel, ruleSheetData,
  scheduleByIncident, sortIncidentsBySchedule,
} from './rule-sheet';
import { incidentSchedule } from './table-derive';
import type { MatchView } from './types';

describe('剧集规则表数据', () => {
  it('First Steps：3 主线 + 3 支线 + 9 身份 + 7 事件，支线 1 条', () => {
    const data = ruleSheetData('first_steps')!;
    expect(data.mainPlots.map((p) => p.id)).toEqual(['murder_plan', 'light_of_the_avenger', 'a_place_to_protect']);
    expect(data.subplots).toHaveLength(3);
    expect(data.roles).toHaveLength(9);
    expect(data.incidents).toHaveLength(7);
    expect(data.set.subplotCount).toBe(1);
    expect(data.set.allowFinalGuess).toBe(false);
  });

  it('Basic Tragedy：5 主线 + 7 支线，支线 2 条', () => {
    const data = ruleSheetData('basic_tragedy')!;
    expect(data.mainPlots).toHaveLength(5);
    expect(data.subplots).toHaveLength(7);
    expect(data.set.subplotCount).toBe(2);
  });

  it('身份上限与友好无视 / 不死徽章', () => {
    expect(roleCapLabel(ROLE_BY_ID.friend)).toBe('上限 2');
    expect(roleCapLabel(ROLE_BY_ID.killer)).toBe('不限');
    expect(roleBadges(ROLE_BY_ID.killer)).toEqual(['友好无视']);
    expect(roleBadges(ROLE_BY_ID.cultist)).toEqual(['绝对友好无视']);
    expect(roleBadges(ROLE_BY_ID.time_traveler)).toEqual(['不死']);
    expect(roleBadges(ROLE_BY_ID.person)).toEqual([]);
  });

  it('剧情必含身份标签含数量区间与特征约束', () => {
    expect(PLOT_BY_ID.sign_with_me.requiredRoles.map(requirementLabel)).toEqual(['关键人物 ×1（少女）']);
    expect(PLOT_BY_ID.a_hideous_script.requiredRoles.map(requirementLabel)).toContain('顽固分子 ×0~2');
    expect(plotHasLossCondition(PLOT_BY_ID.light_of_the_avenger)).toBe(true);
    expect(plotHasLossCondition(PLOT_BY_ID.murder_plan)).toBe(false);
  });

  it('本局日程事件贴上天数并排在最前，主角视角不含凶手', () => {
    const state = createMatch({ matchId: 'RULES1', mode: 'auto', playerCount: 2, scriptId: 'script_01_first_script' });
    const view = projectView(state, 'protagonist_1') as MatchView;
    const schedule = scheduleByIncident(incidentSchedule(view));
    expect([...schedule.keys()].sort()).toEqual(['murder', 'suicide']);
    expect(schedule.get('murder')?.map((row) => row.day)).toEqual([2]);
    expect([...schedule.values()].flat().every((row) => row.culpritId === undefined)).toBe(true);
    const sorted = sortIncidentsBySchedule(ruleSheetData('first_steps')!.incidents, schedule);
    expect(sorted.slice(0, 2).map((inc) => inc.id).sort()).toEqual(['murder', 'suicide']);
  });

  it('速查栏优先级顺序与锚点', () => {
    expect(RESOLUTION_ORDER.map((item) => item.step)).toEqual(['移动禁止', '移动合成', '其他禁止', '效果牌']);
    expect(anchorKey({ kind: 'role', id: 'brain' })).toBe('role:brain');
    expect(anchorSection({ kind: 'plot', id: 'murder_plan' })).toBe('plots');
  });
});
