import {
  ACTION_CARD_IDS,
  CHARACTER_IDS,
  INCIDENT_IDS,
  PLOT_IDS,
  ROLE_IDS,
  SCRIPT_IDS,
  TRAGEDY_SET_IDS,
  isActionCardId,
  isCharacterId,
  isIncidentId,
  isLocationId,
  isPlotId,
  isRoleId,
  isTragedySetId,
  type CharacterId,
  type CharacterTrait,
  type PlotId,
  type RoleId,
} from '@tragedy-looper/shared';
import { ACTION_CARDS } from './action-cards.js';
import { ASSET_MANIFEST } from './assets.js';
import { CHARACTERS, CHARACTER_BY_ID } from './characters.js';
import { INCIDENTS } from './incidents.js';
import { PLOTS, PLOT_BY_ID } from './plots.js';
import { ROLES, ROLE_BY_ID } from './roles.js';
import { OFFICIAL_SCRIPTS, type ScriptDef } from './scripts.js';
import { TRAGEDY_SETS, TRAGEDY_SET_BY_ID } from './tragedy-sets.js';

export interface ScriptValidationIssue {
  readonly code: string;
  readonly message: string;
}

export interface ScriptValidationResult {
  readonly valid: boolean;
  readonly issues: readonly ScriptValidationIssue[];
}

/**
 * 校验单套剧本定义的规则合法性与引用闭合性（供官方剧本自检与未来自定义剧本编辑器共用）。
 */
export function validateScriptDefinition(script: ScriptDef): ScriptValidationResult {
  const issues: ScriptValidationIssue[] = [];

  if (!isTragedySetId(script.tragedySetId)) {
    issues.push({
      code: 'invalid_tragedy_set',
      message: `剧本 ${script.id} 引用了未知剧集：${String(script.tragedySetId)}`,
    });
    return { valid: false, issues };
  }

  const tragedySet = TRAGEDY_SET_BY_ID[script.tragedySetId];

  // 1. 轮回数与天数校验（严格正整数与上下界）
  if (!Number.isInteger(script.daysPerLoop) || script.daysPerLoop < 1) {
    issues.push({
      code: 'invalid_days_per_loop',
      message: `剧本 ${script.id} 的每轮天数必须为 >= 1 的整数`,
    });
  }
  if (!Number.isInteger(script.defaultLoops) || script.defaultLoops < 1) {
    issues.push({
      code: 'invalid_default_loops',
      message: `剧本 ${script.id} 的默认轮回数必须为 >= 1 的整数`,
    });
  }
  if (script.recommendedLoops.length === 0) {
    issues.push({
      code: 'missing_recommended_loops',
      message: `剧本 ${script.id} 至少需要提供 1 个推荐轮回配置`,
    });
  }
  const seenLoopOptions = new Set<number>();
  const validConfiguredLoops: number[] = [];
  for (const opt of script.recommendedLoops) {
    if (!Number.isInteger(opt.loops) || opt.loops < 1) {
      issues.push({
        code: 'invalid_recommended_loops',
        message: `剧本 ${script.id} 的推荐轮回数 ${String(opt.loops)} 必须为 >= 1 的整数`,
      });
      continue;
    }
    if (seenLoopOptions.has(opt.loops)) {
      issues.push({
        code: 'duplicate_recommended_loops',
        message: `剧本 ${script.id} 重复配置了推荐轮回数 ${opt.loops}`,
      });
    }
    seenLoopOptions.add(opt.loops);
    validConfiguredLoops.push(opt.loops);
  }
  if (Number.isInteger(script.defaultLoops) && script.defaultLoops >= 1) {
    validConfiguredLoops.push(script.defaultLoops);
  }
  const defaultLoopOption = script.recommendedLoops.find((opt) => opt.loops === script.defaultLoops);
  if (defaultLoopOption === undefined) {
    issues.push({
      code: 'default_loops_not_in_options',
      message: `剧本 ${script.id} 的默认轮回数 ${script.defaultLoops} 未包含在 recommendedLoops 中`,
    });
  } else if (script.difficulty !== defaultLoopOption.difficulty) {
    issues.push({
      code: 'default_difficulty_mismatch',
      message: `剧本 ${script.id} 的 difficulty (${script.difficulty}) 与默认轮回档 (${defaultLoopOption.loops} 轮) 的难度 (${defaultLoopOption.difficulty}) 不一致`,
    });
  }
  const minConfiguredLoops =
    validConfiguredLoops.length > 0 ? Math.min(...validConfiguredLoops) : 0;

  // 2. 主线与支线合法性校验
  if (!isPlotId(script.mainPlotId)) {
    issues.push({
      code: 'invalid_main_plot',
      message: `剧本 ${script.id} 引用了未知主线：${String(script.mainPlotId)}`,
    });
  } else {
    const mainPlot = PLOT_BY_ID[script.mainPlotId];
    if (mainPlot.kind !== 'main' || !tragedySet.mainPlotIds.includes(script.mainPlotId)) {
      issues.push({
        code: 'main_plot_not_in_set',
        message: `剧本 ${script.id} 的主线 ${script.mainPlotId} 不属于剧集 ${script.tragedySetId}`,
      });
    }
  }

  if (script.subplotIds.length !== tragedySet.subplotCount) {
    issues.push({
      code: 'subplot_count_mismatch',
      message: `剧本 ${script.id} 的支线数量为 ${script.subplotIds.length}，剧集 ${script.tragedySetId} 要求 ${tragedySet.subplotCount}`,
    });
  }

  const seenSubplots = new Set<PlotId>();
  for (const subplotId of script.subplotIds) {
    if (!isPlotId(subplotId)) {
      issues.push({
        code: 'invalid_subplot',
        message: `剧本 ${script.id} 引用了未知支线：${String(subplotId)}`,
      });
      continue;
    }
    if (seenSubplots.has(subplotId)) {
      issues.push({
        code: 'duplicate_subplot',
        message: `剧本 ${script.id} 重复配置了支线：${subplotId}`,
      });
    }
    seenSubplots.add(subplotId);
    const subplot = PLOT_BY_ID[subplotId];
    if (subplot.kind !== 'subplot' || !tragedySet.subplotIds.includes(subplotId)) {
      issues.push({
        code: 'subplot_not_in_set',
        message: `剧本 ${script.id} 的支线 ${subplotId} 不属于剧集 ${script.tragedySetId}`,
      });
    }
  }

  // 收集当前主线 + 支线要求的身份配额与特征约束
  const activePlotIds: PlotId[] = [];
  if (isPlotId(script.mainPlotId)) {
    activePlotIds.push(script.mainPlotId);
  }
  for (const subplotId of seenSubplots) {
    activePlotIds.push(subplotId);
  }

  const plotRoleBounds = new Map<
    RoleId,
    { min: number; max: number; requiredTraits: Set<CharacterTrait> }
  >();
  for (const plotId of activePlotIds) {
    const plot = PLOT_BY_ID[plotId];
    for (const req of plot.requiredRoles) {
      const existing = plotRoleBounds.get(req.roleId);
      if (existing === undefined) {
        const traits = new Set<CharacterTrait>();
        if (req.requiredTrait !== undefined) {
          traits.add(req.requiredTrait);
        }
        plotRoleBounds.set(req.roleId, {
          min: req.min,
          max: req.max,
          requiredTraits: traits,
        });
      } else {
        existing.min += req.min;
        existing.max += req.max;
        if (req.requiredTrait !== undefined) {
          existing.requiredTraits.add(req.requiredTrait);
        }
      }
    }
  }

  // 3. 出场角色与身份分配校验
  const castCharacterIds = new Set<CharacterId>();
  const totalRoleCounts = new Map<RoleId, number>();
  const plotBoundRoleCounts = new Map<RoleId, number>();

  for (const entry of script.cast) {
    if (!isCharacterId(entry.characterId)) {
      issues.push({
        code: 'invalid_cast_character',
        message: `剧本 ${script.id} 包含未知角色：${String(entry.characterId)}`,
      });
      continue;
    }
    if (castCharacterIds.has(entry.characterId)) {
      issues.push({
        code: 'duplicate_cast_character',
        message: `剧本 ${script.id} 重复出场同一角色（严禁兼任双重身份）：${entry.characterId}`,
      });
    }
    castCharacterIds.add(entry.characterId);

    if (!isRoleId(entry.roleId)) {
      issues.push({
        code: 'invalid_cast_role',
        message: `剧本 ${script.id} 为 ${entry.characterId} 分配了未知身份：${String(entry.roleId)}`,
      });
      continue;
    }

    if (!tragedySet.roleIds.includes(entry.roleId)) {
      issues.push({
        code: 'role_not_in_set',
        message: `剧本 ${script.id} 中 ${entry.characterId} 的身份 ${entry.roleId} 不属于剧集 ${script.tragedySetId}`,
      });
    }

    const character = CHARACTER_BY_ID[entry.characterId];
    totalRoleCounts.set(entry.roleId, (totalRoleCounts.get(entry.roleId) ?? 0) + 1);

    // 延迟入场校验（严格整数且不大于最低轮回档，避免低轮回档永不入场）
    if (character.requiresEntersOnLoop) {
      if (
        entry.entersOnLoop === undefined ||
        !Number.isInteger(entry.entersOnLoop) ||
        entry.entersOnLoop < 1 ||
        (minConfiguredLoops > 0 && entry.entersOnLoop > minConfiguredLoops)
      ) {
        issues.push({
          code: 'invalid_enters_on_loop',
          message: `剧本 ${script.id} 中 ${entry.characterId} 必须指定合法整数 entersOnLoop（1..${minConfiguredLoops}）`,
        });
      }
    } else if (
      entry.entersOnLoop !== undefined &&
      (!Number.isInteger(entry.entersOnLoop) ||
        entry.entersOnLoop < 1 ||
        (minConfiguredLoops > 0 && entry.entersOnLoop > minConfiguredLoops))
    ) {
      issues.push({
        code: 'invalid_enters_on_loop',
        message: `剧本 ${script.id} 中 ${entry.characterId} 的 entersOnLoop 必须为 1..${minConfiguredLoops} 范围内的整数`,
      });
    }

    // 领地校验（大人物必选；其他角色若传入 turf 亦须为合法地点 ID）
    if (character.requiresTurf) {
      if (entry.turf === undefined || !isLocationId(entry.turf)) {
        issues.push({
          code: 'missing_boss_turf',
          message: `剧本 ${script.id} 中 ${entry.characterId} 必须指定合法领地 turf`,
        });
      }
    } else if (entry.turf !== undefined && !isLocationId(entry.turf)) {
      issues.push({
        code: 'invalid_turf',
        message: `剧本 ${script.id} 中 ${entry.characterId} 的 turf 字段非法：${String(entry.turf)}`,
      });
    }

    // 初始地点覆盖校验
    if (entry.initialLocationOverride !== undefined) {
      if (!isLocationId(entry.initialLocationOverride)) {
        issues.push({
          code: 'invalid_initial_location_override',
          message: `剧本 ${script.id} 中 ${entry.characterId} 的 initialLocationOverride 非法`,
        });
      } else if (character.forbiddenLocations.includes(entry.initialLocationOverride)) {
        issues.push({
          code: 'initial_location_forbidden',
          message: `剧本 ${script.id} 中 ${entry.characterId} 的初始地点 ${entry.initialLocationOverride} 位于其禁入区`,
        });
      }
    }

    // 意外因素（Mystery Boy）剧外身份专项校验
    if (character.plotlessRoleOnly) {
      if (entry.roleId === 'person') {
        issues.push({
          code: 'mystery_boy_cannot_be_person',
          message: `剧本 ${script.id} 中意外因素（${entry.characterId}）不可分配为路人 person`,
        });
      } else if (plotRoleBounds.has(entry.roleId)) {
        issues.push({
          code: 'mystery_boy_role_in_plots',
          message: `剧本 ${script.id} 中意外因素（${entry.characterId}）必须持有当前剧情未包含的身份，不能为 ${entry.roleId}`,
        });
      }
    } else if (entry.roleId !== 'person') {
      plotBoundRoleCounts.set(entry.roleId, (plotBoundRoleCounts.get(entry.roleId) ?? 0) + 1);
      const roleBound = plotRoleBounds.get(entry.roleId);
      if (roleBound !== undefined) {
        for (const requiredTrait of roleBound.requiredTraits) {
          if (!character.traits.includes(requiredTrait)) {
            issues.push({
              code: 'role_trait_constraint_violated',
              message: `剧本 ${script.id} 中担任 ${entry.roleId} 的角色 ${entry.characterId} 缺少剧情要求的特征标签：${requiredTrait}`,
            });
          }
        }
      }
    }
  }

  // 全剧本身份上限校验（含意外因素）
  for (const [roleId, count] of totalRoleCounts.entries()) {
    const roleDef = ROLE_BY_ID[roleId];
    if (roleDef.maxPerScript !== null && count > roleDef.maxPerScript) {
      issues.push({
        code: 'role_exceeds_max_per_script',
        message: `剧本 ${script.id} 中身份 ${roleId} 出现 ${count} 次，超过硬上限 ${roleDef.maxPerScript}`,
      });
    }
  }

  // 剧情所需身份配额精确匹配校验（排除意外因素的剧外身份）
  for (const [roleId, bounds] of plotRoleBounds.entries()) {
    const roleDef = ROLE_BY_ID[roleId];
    const effectiveMin =
      roleDef.maxPerScript !== null ? Math.min(bounds.min, roleDef.maxPerScript) : bounds.min;
    const effectiveMax =
      roleDef.maxPerScript !== null ? Math.min(bounds.max, roleDef.maxPerScript) : bounds.max;
    const actual = plotBoundRoleCounts.get(roleId) ?? 0;

    if (actual < effectiveMin || actual > effectiveMax) {
      issues.push({
        code: 'plot_role_count_mismatch',
        message: `剧本 ${script.id} 中剧情要求身份 ${roleId} 数量为 ${effectiveMin}..${effectiveMax}，实际分配 ${actual}`,
      });
    }
  }

  for (const [roleId, actual] of plotBoundRoleCounts.entries()) {
    if (!plotRoleBounds.has(roleId) && actual > 0) {
      issues.push({
        code: 'unexpected_non_plot_role',
        message: `剧本 ${script.id} 分配了非当前主/支线所需的身份 ${roleId}（${actual} 人）`,
      });
    }
  }

  // 4. 事件日程校验
  const seenIncidentDays = new Set<number>();
  let previousDay = 0;
  for (const incidentEntry of script.incidents) {
    if (
      !Number.isInteger(incidentEntry.day) ||
      incidentEntry.day < 1 ||
      incidentEntry.day > script.daysPerLoop
    ) {
      issues.push({
        code: 'incident_day_out_of_range',
        message: `剧本 ${script.id} 的事件日 Day ${incidentEntry.day} 必须为 1..${script.daysPerLoop} 的整数`,
      });
    }
    if (seenIncidentDays.has(incidentEntry.day)) {
      issues.push({
        code: 'duplicate_incident_day',
        message: `剧本 ${script.id} 在 Day ${incidentEntry.day} 安排了多个事件`,
      });
    }
    seenIncidentDays.add(incidentEntry.day);

    if (incidentEntry.day < previousDay) {
      issues.push({
        code: 'incidents_not_sorted',
        message: `剧本 ${script.id} 的事件日程未按天数递增排序`,
      });
    }
    previousDay = incidentEntry.day;

    if (!isIncidentId(incidentEntry.incidentId)) {
      issues.push({
        code: 'invalid_incident',
        message: `剧本 ${script.id} 引用了未知事件：${String(incidentEntry.incidentId)}`,
      });
    } else if (!tragedySet.incidentIds.includes(incidentEntry.incidentId)) {
      issues.push({
        code: 'incident_not_in_set',
        message: `剧本 ${script.id} 的事件 ${incidentEntry.incidentId} 不属于剧集 ${script.tragedySetId}`,
      });
    }

    if (!castCharacterIds.has(incidentEntry.culpritId)) {
      issues.push({
        code: 'culprit_not_in_cast',
        message: `剧本 ${script.id} Day ${incidentEntry.day} 的犯人 ${incidentEntry.culpritId} 未在本剧本出场`,
      });
    }
  }

  // 5. 特殊规则校验
  for (const specialRule of script.specialRules) {
    if (specialRule.code === 'remove_action_card' && !isActionCardId(specialRule.cardId)) {
      issues.push({
        code: 'invalid_special_rule_card',
        message: `剧本 ${script.id} 特殊规则引用了未知行动牌：${String(specialRule.cardId)}`,
      });
    }
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}

/**
 * 校验整个静态内容目录与 packages/shared ID 常量、asset-manifest.json 以及全部 10 套官方剧本的 1:1 闭合性。
 */
export function validateStaticCatalog(): ScriptValidationResult {
  const issues: ScriptValidationIssue[] = [];

  // ID 集合 1:1 对齐
  const checkExactSet = (label: string, expected: readonly string[], actual: readonly string[]) => {
    const expectedSet = new Set(expected);
    const actualSet = new Set(actual);
    if (expected.length !== actual.length || expectedSet.size !== actualSet.size) {
      issues.push({
        code: `${label}_count_mismatch`,
        message: `${label} 目录数量不匹配：期望 ${expected.length}，实际 ${actual.length}`,
      });
    }
    for (const id of expected) {
      if (!actualSet.has(id)) {
        issues.push({
          code: `${label}_missing_id`,
          message: `${label} 缺少规范 ID：${id}`,
        });
      }
    }
  };

  checkExactSet('characters', CHARACTER_IDS, CHARACTERS.map((c) => c.id));
  checkExactSet('action_cards', ACTION_CARD_IDS, ACTION_CARDS.map((c) => c.id));
  checkExactSet('roles', ROLE_IDS, ROLES.map((r) => r.id));
  checkExactSet('plots', PLOT_IDS, PLOTS.map((p) => p.id));
  checkExactSet('incidents', INCIDENT_IDS, INCIDENTS.map((i) => i.id));
  checkExactSet('tragedy_sets', TRAGEDY_SET_IDS, TRAGEDY_SETS.map((s) => s.id));
  checkExactSet('scripts', SCRIPT_IDS, OFFICIAL_SCRIPTS.map((s) => s.id));

  // asset-manifest 1:1 核对（角色卡 18 张 + 行动牌 34 张）
  const manifestCharacterIds = ASSET_MANIFEST.assets
    .filter((entry) => entry.category === 'character')
    .map((entry) => entry.id);
  checkExactSet('manifest_characters', CHARACTER_IDS, manifestCharacterIds);

  const manifestActionCards = ASSET_MANIFEST.assets.filter(
    (entry) => entry.category === 'action_card',
  );
  checkExactSet(
    'manifest_action_cards',
    ACTION_CARD_IDS,
    manifestActionCards.map((entry) => entry.id),
  );

  for (const manifestCard of manifestActionCards) {
    const cardDef = ACTION_CARDS.find((card) => card.id === manifestCard.id);
    if (cardDef === undefined) {
      continue;
    }
    if (
      manifestCard.deckId !== cardDef.deckId ||
      manifestCard.cardKind !== cardDef.kind ||
      manifestCard.oncePerLoop !== cardDef.oncePerLoop
    ) {
      issues.push({
        code: 'manifest_action_card_drift',
        message: `行动牌 ${cardDef.id} 与 asset-manifest.json 属性不一致`,
      });
    }
  }

  // 剧集引用闭合性与无重复性校验
  const checkNoDuplicates = (scope: string, ids: readonly string[]) => {
    if (new Set(ids).size !== ids.length) {
      issues.push({
        code: 'tragedy_set_duplicate_id',
        message: `${scope} 存在重复 ID`,
      });
    }
  };

  for (const tragedySet of TRAGEDY_SETS) {
    checkNoDuplicates(`剧集 ${tragedySet.id}.mainPlotIds`, tragedySet.mainPlotIds);
    checkNoDuplicates(`剧集 ${tragedySet.id}.subplotIds`, tragedySet.subplotIds);
    checkNoDuplicates(`剧集 ${tragedySet.id}.roleIds`, tragedySet.roleIds);
    checkNoDuplicates(`剧集 ${tragedySet.id}.incidentIds`, tragedySet.incidentIds);

    for (const mainPlotId of tragedySet.mainPlotIds) {
      const plot = PLOT_BY_ID[mainPlotId];
      if (plot.kind !== 'main') {
        issues.push({
          code: 'tragedy_set_main_plot_kind',
          message: `剧集 ${tragedySet.id} 的主线 ${mainPlotId} 类型不是 main`,
        });
      }
      for (const req of plot.requiredRoles) {
        if (!tragedySet.roleIds.includes(req.roleId)) {
          issues.push({
            code: 'tragedy_set_missing_required_role',
            message: `剧集 ${tragedySet.id} 主线 ${mainPlotId} 要求的身份 ${req.roleId} 未包含在 roleIds 中`,
          });
        }
      }
    }
    for (const subplotId of tragedySet.subplotIds) {
      const plot = PLOT_BY_ID[subplotId];
      if (plot.kind !== 'subplot') {
        issues.push({
          code: 'tragedy_set_subplot_kind',
          message: `剧集 ${tragedySet.id} 的支线 ${subplotId} 类型不是 subplot`,
        });
      }
      for (const req of plot.requiredRoles) {
        if (!tragedySet.roleIds.includes(req.roleId)) {
          issues.push({
            code: 'tragedy_set_missing_required_role',
            message: `剧集 ${tragedySet.id} 支线 ${subplotId} 要求的身份 ${req.roleId} 未包含在 roleIds 中`,
          });
        }
      }
    }
  }

  // 官方剧本编号 1..N 连续唯一校验 + 逐一合法性校验
  const seenScriptNumbers = new Set<number>();
  OFFICIAL_SCRIPTS.forEach((script, index) => {
    const expectedNumber = index + 1;
    if (script.number !== expectedNumber || seenScriptNumbers.has(script.number)) {
      issues.push({
        code: 'official_script_number_invalid',
        message: `官方剧本 ${script.id} 编号异常：期望 ${expectedNumber}，实际 ${script.number}`,
      });
    }
    seenScriptNumbers.add(script.number);

    const result = validateScriptDefinition(script);
    issues.push(...result.issues);
  });

  return {
    valid: issues.length === 0,
    issues,
  };
}
