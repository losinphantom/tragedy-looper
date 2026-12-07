import type { CharacterId, IncidentId, LocationId } from '@tragedy-looper/shared';
import { ALL_LOCATIONS, getCharacterDef, getIncidentDef, getLocationNameZh } from './catalog.js';
import { enterSwitchLeaderPhase } from './day-end.js';
import {
  adjustCharacterToken,
  adjustLocationIntrigue,
  appendLog,
  failCurrentLoop,
  formatTokenTypeZh,
  getEffectiveForbiddenLocations,
  getLivingCharactersOnBoard,
  getOriginalRole,
  getScheduledIncidentForDay,
  hasKeyPersonDeathLossAbility,
  isPhysicallyInSameLocation,
  killCharacter,
  withCharacterUpdate,
} from './helpers.js';
import type { AuditLogEntry, EngineMatchState, TokenType } from './types.js';

// ============================================================================
// 步骤 ⑦ 事件结算阶段（R-10 三态判定 + 全部 9 种基础事件完整实现）
// ============================================================================

function recordIncidentOutcome(
  state: EngineMatchState,
  day: number,
  incidentId: IncidentId,
  outcome: 'not_triggered' | 'occurred_no_effect' | 'resolved',
): EngineMatchState {
  return {
    ...state,
    dayState: {
      ...state.dayState,
      incidentRecords: {
        ...state.dayState.incidentRecords,
        [day]: { day, incidentId, outcome },
      },
    },
  };
}

export function enterIncidentsPhase(
  initialState: EngineMatchState,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  let state: EngineMatchState = {
    ...initialState,
    dayState: {
      ...initialState.dayState,
      phase: 'incidents',
    },
  };
  const events: AuditLogEntry[] = [];
  const day = state.dayState.currentDay;
  const scheduled = getScheduledIncidentForDay(state.secretScenario, day);

  if (!scheduled) {
    const switchRes = enterSwitchLeaderPhase(state);
    return { state: switchRes.state, events: switchRes.events };
  }

  const incidentDef = getIncidentDef(scheduled.incidentId);
  const culprit = state.dayState.characters[scheduled.culpritId];
  const culpritDef = getCharacterDef(scheduled.culpritId);

  // R-10 状态 1：not_triggered（凶手未入场、已死亡、本轮被手下 3 心压制、或不安未达上限）
  if (
    !culprit ||
    !culprit.onBoard ||
    !culprit.alive ||
    culprit.incidentSuppressedThisLoop ||
    culprit.paranoia < culpritDef.paranoiaLimit
  ) {
    state = recordIncidentOutcome(state, day, scheduled.incidentId, 'not_triggered');
    const pub = appendLog(
      state,
      'public',
      'incident',
      `第 ${day} 天预定事件「${incidentDef.nameZh}」未发生。`,
      { day, incidentId: scheduled.incidentId, outcome: 'not_triggered' },
    );
    state = pub.state;
    events.push(pub.entry);
    const switchRes = enterSwitchLeaderPhase(state);
    return { state: switchRes.state, events: [...events, ...switchRes.events] };
  }

  const { incidentId, culpritId } = scheduled;

  switch (incidentId) {
    case 'suicide': {
      state = recordIncidentOutcome(state, day, incidentId, 'resolved');
      const pub = appendLog(
        state,
        'public',
        'incident',
        `事件「${incidentDef.nameZh}」发生了！`,
        { day, incidentId, outcome: 'resolved' },
      );
      state = pub.state;
      events.push(pub.entry);

      const killRes = killCharacter(state, culpritId, { causeSecret: '自杀事件触发' });
      state = killRes.state;
      events.push(...killRes.events);
      if (killRes.loopFailed) {
        return { state, events };
      }
      const switchRes = enterSwitchLeaderPhase(state);
      return { state: switchRes.state, events: [...events, ...switchRes.events] };
    }

    case 'foul_evil': {
      state = recordIncidentOutcome(state, day, incidentId, 'resolved');
      const adj = adjustLocationIntrigue(state, 'shrine', 2);
      state = adj.state;
      const pub = appendLog(
        state,
        'public',
        'incident',
        `事件「${incidentDef.nameZh}」发生：神社增加了 2 点阴谋！`,
        { day, incidentId, outcome: 'resolved', locationId: 'shrine', delta: 2 },
      );
      state = pub.state;
      events.push(pub.entry);
      const switchRes = enterSwitchLeaderPhase(state);
      return { state: switchRes.state, events: [...events, ...switchRes.events] };
    }

    case 'hospital_incident': {
      const hospIntrigue = state.dayState.locationIntrigue.hospital;
      if (hospIntrigue <= 0) {
        state = recordIncidentOutcome(state, day, incidentId, 'occurred_no_effect');
        const pub = appendLog(
          state,
          'public',
          'incident',
          `事件「${incidentDef.nameZh}」发生了，但没有产生效果。`,
          { day, incidentId, outcome: 'occurred_no_effect' },
        );
        state = pub.state;
        events.push(pub.entry);
        const switchRes = enterSwitchLeaderPhase(state);
        return { state: switchRes.state, events: [...events, ...switchRes.events] };
      }

      state = recordIncidentOutcome(state, day, incidentId, 'resolved');
      const pub = appendLog(
        state,
        'public',
        'incident',
        `事件「${incidentDef.nameZh}」爆发！医院内陷入惨剧！`,
        { day, incidentId, outcome: 'resolved' },
      );
      state = pub.state;
      events.push(pub.entry);

      const hospitalLiving = state.secretScenario.castCharacterIds.filter((cid) => {
        const c = state.dayState.characters[cid];
        return Boolean(c && c.onBoard && c.alive && c.location === 'hospital');
      });

      if (hospIntrigue >= 2) {
        // 语义 2 & 语义 8：先杀死医院全部活人（保证其中 Friend 死亡并在 failCurrentLoop 中强制公开身份），再触发 protagonists_killed
        for (const victimId of hospitalLiving) {
          const killRes = killCharacter(state, victimId, {
            deferKeyPersonLoss: true,
            causeSecret: '医院事件（阴谋≥2）医院全员死亡',
          });
          state = killRes.state;
          events.push(...killRes.events);
        }
        const failed = failCurrentLoop(
          state,
          'protagonists_killed',
          '医院事件触发且医院阴谋 ≥ 2，医院全员死亡且主角团遇害。',
        );
        return { state: failed.state, events: [...events, ...failed.events] };
      }

      // 医院阴谋 === 1：同步杀死医院内全部活人（避免遇到靠前的关键人物提前短路导致其余活人幸存或院内挚友漏掉暴露清算）
      const deadKeyLossVictims: CharacterId[] = [];
      for (const victimId of hospitalLiving) {
        const killRes = killCharacter(state, victimId, {
          deferKeyPersonLoss: true,
          causeSecret: '医院事件（阴谋=1）医院全员死亡',
        });
        state = killRes.state;
        events.push(...killRes.events);
        if (killRes.actuallyDied && hasKeyPersonDeathLossAbility(state, victimId)) {
          deadKeyLossVictims.push(victimId);
        }
      }

      if (deadKeyLossVictims.length > 0) {
        const names = deadKeyLossVictims
          .map((id) => {
            const roleLabel =
              getOriginalRole(state.secretScenario, id) === 'key_person'
                ? '关键人物'
                : '都市阴谋≥2的因子';
            return `${getCharacterDef(id).nameZh}（${roleLabel}）`;
          })
          .join('、');
        const failed = failCurrentLoop(
          state,
          'rule_loss',
          `医院事件（阴谋=1）导致 ${names} 死亡，触发即时败北条件。`,
        );
        return { state: failed.state, events: [...events, ...failed.events] };
      }

      const switchRes = enterSwitchLeaderPhase(state);
      return { state: switchRes.state, events: [...events, ...switchRes.events] };
    }

    case 'murder': {
      // 语义 9：事件同地判定严格按物理位置（不受大人物领地影响）
      const candidates = state.secretScenario.castCharacterIds.filter((cid) => {
        if (cid === culpritId) return false;
        const c = state.dayState.characters[cid];
        return Boolean(c && c.onBoard && c.alive && isPhysicallyInSameLocation(state, culpritId, cid));
      });
      if (candidates.length === 0) {
        state = recordIncidentOutcome(state, day, incidentId, 'occurred_no_effect');
        const pub = appendLog(
          state,
          'public',
          'incident',
          `事件「${incidentDef.nameZh}」发生了，但没有产生效果。`,
          { day, incidentId, outcome: 'occurred_no_effect' },
        );
        state = pub.state;
        events.push(pub.entry);
        const switchRes = enterSwitchLeaderPhase(state);
        return { state: switchRes.state, events: [...events, ...switchRes.events] };
      }
      if (candidates.length === 1 && candidates[0] !== undefined) {
        state = recordIncidentOutcome(state, day, incidentId, 'resolved');
        const pub = appendLog(
          state,
          'public',
          'incident',
          `事件「${incidentDef.nameZh}」发生了！`,
          { day, incidentId, outcome: 'resolved' },
        );
        state = pub.state;
        events.push(pub.entry);
        const killRes = killCharacter(state, candidates[0], { causeSecret: '杀人事件触发' });
        state = killRes.state;
        events.push(...killRes.events);
        if (killRes.loopFailed) {
          return { state, events };
        }
        const switchRes = enterSwitchLeaderPhase(state);
        return { state: switchRes.state, events: [...events, ...switchRes.events] };
      }

      state = {
        ...state,
        dayState: {
          ...state.dayState,
          pendingDecision: {
            kind: 'resolve_incident_choice',
            actorSeat: 'mastermind',
            day,
            incidentId,
            culpritId,
            candidateCharacterIds: candidates,
          },
        },
      };
      const priv = appendLog(
        state,
        'mastermind_only',
        'incident',
        `事件「${incidentDef.nameZh}」触发，请剧作家从同地存活角色中选择 1 名遇害者。`,
      );
      return { state: priv.state, events: [priv.entry] };
    }

    case 'faraway_murder': {
      const candidates = getLivingCharactersOnBoard(state)
        .filter((c) => c.intrigue >= 2)
        .map((c) => c.characterId);
      if (candidates.length === 0) {
        state = recordIncidentOutcome(state, day, incidentId, 'occurred_no_effect');
        const pub = appendLog(
          state,
          'public',
          'incident',
          `事件「${incidentDef.nameZh}」发生了，但没有产生效果。`,
          { day, incidentId, outcome: 'occurred_no_effect' },
        );
        state = pub.state;
        events.push(pub.entry);
        const switchRes = enterSwitchLeaderPhase(state);
        return { state: switchRes.state, events: [...events, ...switchRes.events] };
      }
      if (candidates.length === 1 && candidates[0] !== undefined) {
        state = recordIncidentOutcome(state, day, incidentId, 'resolved');
        const pub = appendLog(
          state,
          'public',
          'incident',
          `事件「${incidentDef.nameZh}」发生了！`,
          { day, incidentId, outcome: 'resolved' },
        );
        state = pub.state;
        events.push(pub.entry);
        const killRes = killCharacter(state, candidates[0], { causeSecret: '远距谋杀事件触发' });
        state = killRes.state;
        events.push(...killRes.events);
        if (killRes.loopFailed) {
          return { state, events };
        }
        const switchRes = enterSwitchLeaderPhase(state);
        return { state: switchRes.state, events: [...events, ...switchRes.events] };
      }

      state = {
        ...state,
        dayState: {
          ...state.dayState,
          pendingDecision: {
            kind: 'resolve_incident_choice',
            actorSeat: 'mastermind',
            day,
            incidentId,
            culpritId,
            candidateCharacterIds: candidates,
          },
        },
      };
      const priv = appendLog(
        state,
        'mastermind_only',
        'incident',
        `事件「${incidentDef.nameZh}」触发，请剧作家选择 1 名阴谋 ≥ 2 的存活角色击杀。`,
      );
      return { state: priv.state, events: [priv.entry] };
    }

    case 'missing_person': {
      // 语义 4：受禁入区限制，允许选犯人当前所在地点并放 1 阴谋
      const forbidden = getEffectiveForbiddenLocations(state, culpritId);
      const legalLocations = ALL_LOCATIONS.filter((loc) => !forbidden.includes(loc));
      if (legalLocations.length === 0) {
        state = recordIncidentOutcome(state, day, incidentId, 'occurred_no_effect');
        const pub = appendLog(
          state,
          'public',
          'incident',
          `事件「${incidentDef.nameZh}」发生了，但没有产生效果。`,
          { day, incidentId, outcome: 'occurred_no_effect' },
        );
        state = pub.state;
        events.push(pub.entry);
        const switchRes = enterSwitchLeaderPhase(state);
        return { state: switchRes.state, events: [...events, ...switchRes.events] };
      }
      if (legalLocations.length === 1 && legalLocations[0] !== undefined) {
        const dest = legalLocations[0];
        const prevLocation = culprit.location;
        const moved = dest !== prevLocation;
        state = recordIncidentOutcome(state, day, incidentId, 'resolved');
        state = withCharacterUpdate(state, culpritId, (c) => ({ ...c, location: dest }));
        state = adjustLocationIntrigue(state, dest, 1).state;
        const pubMessage = moved
          ? `事件「${incidentDef.nameZh}」发生：${culpritDef.nameZh} 移动至${getLocationNameZh(dest)}，且${getLocationNameZh(dest)}增加了 1 点阴谋。`
          : `事件「${incidentDef.nameZh}」发生：${getLocationNameZh(dest)}增加了 1 点阴谋。`;
        const pub = appendLog(state, 'public', 'incident', pubMessage, {
          day,
          incidentId,
          outcome: 'resolved',
          locationId: dest,
        });
        state = pub.state;
        events.push(pub.entry);
        if (!moved) {
          const priv = appendLog(
            state,
            'mastermind_only',
            'incident',
            `事件「${incidentDef.nameZh}」详情：犯人 ${culpritDef.nameZh} 留在原地点${getLocationNameZh(dest)}，该地点 +1 阴谋。`,
          );
          state = priv.state;
          events.push(priv.entry);
        }
        const switchRes = enterSwitchLeaderPhase(state);
        return { state: switchRes.state, events: [...events, ...switchRes.events] };
      }

      state = {
        ...state,
        dayState: {
          ...state.dayState,
          pendingDecision: {
            kind: 'resolve_incident_choice',
            actorSeat: 'mastermind',
            day,
            incidentId,
            culpritId,
            candidateLocations: legalLocations,
          },
        },
      };
      const priv = appendLog(
        state,
        'mastermind_only',
        'incident',
        `事件「${incidentDef.nameZh}」触发，请剧作家选择凶手移动的合法地点并放置 1 点阴谋。`,
      );
      return { state: priv.state, events: [priv.entry] };
    }

    case 'increasing_unease': {
      const living = getLivingCharactersOnBoard(state).map((c) => c.characterId);
      if (living.length === 0) {
        state = recordIncidentOutcome(state, day, incidentId, 'occurred_no_effect');
        const pub = appendLog(
          state,
          'public',
          'incident',
          `事件「${incidentDef.nameZh}」发生了，但没有产生效果。`,
          { day, incidentId, outcome: 'occurred_no_effect' },
        );
        state = pub.state;
        events.push(pub.entry);
        const switchRes = enterSwitchLeaderPhase(state);
        return { state: switchRes.state, events: [...events, ...switchRes.events] };
      }
      if (living.length === 1 && living[0] !== undefined) {
        const onlyId = living[0];
        state = recordIncidentOutcome(state, day, incidentId, 'resolved');
        state = adjustCharacterToken(state, onlyId, 'paranoia', 2).state;
        const pub = appendLog(
          state,
          'public',
          'incident',
          `事件「${incidentDef.nameZh}」发生：${getCharacterDef(onlyId).nameZh} 增加了 2 点不安。`,
          { day, incidentId, outcome: 'resolved' },
        );
        state = pub.state;
        events.push(pub.entry);
        const switchRes = enterSwitchLeaderPhase(state);
        return { state: switchRes.state, events: [...events, ...switchRes.events] };
      }

      state = {
        ...state,
        dayState: {
          ...state.dayState,
          pendingDecision: {
            kind: 'resolve_incident_choice',
            actorSeat: 'mastermind',
            day,
            incidentId,
            culpritId,
            candidateCharacterIds: living,
            secondaryCharacterIds: living,
          },
        },
      };
      const priv = appendLog(
        state,
        'mastermind_only',
        'incident',
        `事件「${incidentDef.nameZh}」触发，请剧作家选择 1 名角色 +2 不安、另 1 名不同角色 +1 阴谋。`,
      );
      return { state: priv.state, events: [priv.entry] };
    }

    case 'spreading': {
      // 语义 3：移除至多 2 好感并把实际移除的等量好感转移给另一活角色；若全场活角色均无好感则 occurred_no_effect
      const living = getLivingCharactersOnBoard(state);
      const sources = living.filter((c) => c.goodwill >= 1).map((c) => c.characterId);
      const allLivingIds = living.map((c) => c.characterId);

      if (sources.length === 0 || allLivingIds.length < 2) {
        state = recordIncidentOutcome(state, day, incidentId, 'occurred_no_effect');
        const pub = appendLog(
          state,
          'public',
          'incident',
          `事件「${incidentDef.nameZh}」发生了，但没有产生效果。`,
          { day, incidentId, outcome: 'occurred_no_effect' },
        );
        state = pub.state;
        events.push(pub.entry);
        const switchRes = enterSwitchLeaderPhase(state);
        return { state: switchRes.state, events: [...events, ...switchRes.events] };
      }

      if (sources.length === 1 && allLivingIds.length === 2) {
        const fromId = sources[0]!;
        const toId = allLivingIds.find((id) => id !== fromId)!;
        const fromChar = state.dayState.characters[fromId]!;
        const moved = Math.min(2, fromChar.goodwill);
        state = recordIncidentOutcome(state, day, incidentId, 'resolved');
        state = adjustCharacterToken(state, fromId, 'goodwill', -moved).state;
        state = adjustCharacterToken(state, toId, 'goodwill', moved).state;
        const pub = appendLog(
          state,
          'public',
          'incident',
          `事件「${incidentDef.nameZh}」发生：${getCharacterDef(fromId).nameZh} 的 ${moved} 点好感转移至 ${getCharacterDef(toId).nameZh}。`,
          { day, incidentId, outcome: 'resolved', fromId, toId, moved },
        );
        state = pub.state;
        events.push(pub.entry);
        const switchRes = enterSwitchLeaderPhase(state);
        return { state: switchRes.state, events: [...events, ...switchRes.events] };
      }

      state = {
        ...state,
        dayState: {
          ...state.dayState,
          pendingDecision: {
            kind: 'resolve_incident_choice',
            actorSeat: 'mastermind',
            day,
            incidentId,
            culpritId,
            candidateCharacterIds: sources,
            secondaryCharacterIds: allLivingIds,
          },
        },
      };
      const priv = appendLog(
        state,
        'mastermind_only',
        'incident',
        `事件「${incidentDef.nameZh}」触发，请剧作家选择移出好感的角色与接收好感的另一角色。`,
      );
      return { state: priv.state, events: [priv.entry] };
    }

    case 'butterfly_effect': {
      // 语义 9：严格物理同地存活角色（含凶手本人）
      const candidates = state.secretScenario.castCharacterIds.filter((cid) => {
        const c = state.dayState.characters[cid];
        return Boolean(c && c.onBoard && c.alive && isPhysicallyInSameLocation(state, culpritId, cid));
      });
      state = {
        ...state,
        dayState: {
          ...state.dayState,
          pendingDecision: {
            kind: 'resolve_incident_choice',
            actorSeat: 'mastermind',
            day,
            incidentId,
            culpritId,
            candidateCharacterIds: candidates,
          },
        },
      };
      const priv = appendLog(
        state,
        'mastermind_only',
        'incident',
        `事件「${incidentDef.nameZh}」触发，请剧作家选择凶手同地 1 名角色及放置的指示物类型。`,
      );
      return { state: priv.state, events: [priv.entry] };
    }
  }
}

export function handleResolveIncidentChoice(
  initialState: EngineMatchState,
  actorSeat: string,
  params: {
    readonly targetCharacterId?: CharacterId;
    readonly secondaryCharacterId?: CharacterId;
    readonly targetLocationId?: LocationId;
    readonly tokenType?: TokenType;
  },
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  if (actorSeat !== 'mastermind') {
    throw new Error('仅剧作家可选择事件结算目标');
  }
  const pending = initialState.dayState.pendingDecision;
  if (!pending || pending.kind !== 'resolve_incident_choice') {
    throw new Error('当前没有待决的事件目标选择');
  }

  const { day, incidentId, culpritId } = pending;
  const incidentDef = getIncidentDef(incidentId);
  const { pendingDecision: _cleared, ...restDay } = initialState.dayState;
  let state: EngineMatchState = {
    ...initialState,
    dayState: restDay,
  };
  const events: AuditLogEntry[] = [];

  switch (incidentId) {
    case 'murder':
    case 'faraway_murder': {
      const targetId = params.targetCharacterId;
      if (!targetId || !pending.candidateCharacterIds?.includes(targetId)) {
        throw new Error('所选事件遇害目标不合法');
      }
      state = recordIncidentOutcome(state, day, incidentId, 'resolved');
      const pub = appendLog(
        state,
        'public',
        'incident',
        `事件「${incidentDef.nameZh}」发生了！`,
        { day, incidentId, outcome: 'resolved' },
      );
      state = pub.state;
      events.push(pub.entry);

      const killRes = killCharacter(state, targetId, {
        causeSecret: `事件「${incidentDef.nameZh}」击杀`,
      });
      state = killRes.state;
      events.push(...killRes.events);
      if (killRes.loopFailed) {
        return { state, events };
      }
      break;
    }

    case 'missing_person': {
      const dest = params.targetLocationId;
      if (!dest || !pending.candidateLocations?.includes(dest)) {
        throw new Error('行踪不明事件的目标地点不合法（可能处于角色禁入区）');
      }
      const prevLocation = state.dayState.characters[culpritId]?.location;
      const moved = prevLocation !== undefined && dest !== prevLocation;
      state = recordIncidentOutcome(state, day, incidentId, 'resolved');
      state = withCharacterUpdate(state, culpritId, (c) => ({ ...c, location: dest }));
      state = adjustLocationIntrigue(state, dest, 1).state;
      const pubMessage = moved
        ? `事件「${incidentDef.nameZh}」发生：${getCharacterDef(culpritId).nameZh} 移动至${getLocationNameZh(dest)}，且${getLocationNameZh(dest)}增加了 1 点阴谋。`
        : `事件「${incidentDef.nameZh}」发生：${getLocationNameZh(dest)}增加了 1 点阴谋。`;
      const pub = appendLog(state, 'public', 'incident', pubMessage, {
        day,
        incidentId,
        outcome: 'resolved',
        locationId: dest,
      });
      state = pub.state;
      events.push(pub.entry);
      if (!moved) {
        const priv = appendLog(
          state,
          'mastermind_only',
          'incident',
          `事件「${incidentDef.nameZh}」详情：犯人 ${getCharacterDef(culpritId).nameZh} 留在原地点${getLocationNameZh(dest)}，该地点 +1 阴谋。`,
        );
        state = priv.state;
        events.push(priv.entry);
      }
      break;
    }

    case 'increasing_unease': {
      const paranoiaTarget = params.targetCharacterId;
      const intrigueTarget = params.secondaryCharacterId;
      if (
        !paranoiaTarget ||
        !intrigueTarget ||
        paranoiaTarget === intrigueTarget ||
        !pending.candidateCharacterIds?.includes(paranoiaTarget) ||
        !pending.secondaryCharacterIds?.includes(intrigueTarget)
      ) {
        throw new Error('不安扩散事件必须指定两名不同的存活角色');
      }
      state = recordIncidentOutcome(state, day, incidentId, 'resolved');
      state = adjustCharacterToken(state, paranoiaTarget, 'paranoia', 2).state;
      state = adjustCharacterToken(state, intrigueTarget, 'intrigue', 1).state;
      const pub = appendLog(
        state,
        'public',
        'incident',
        `事件「${incidentDef.nameZh}」发生：${getCharacterDef(paranoiaTarget).nameZh} 增加了 2 点不安，${getCharacterDef(intrigueTarget).nameZh} 增加了 1 点阴谋。`,
        { day, incidentId, outcome: 'resolved', paranoiaTarget, intrigueTarget },
      );
      state = pub.state;
      events.push(pub.entry);
      break;
    }

    case 'spreading': {
      const fromId = params.targetCharacterId;
      const toId = params.secondaryCharacterId;
      if (
        !fromId ||
        !toId ||
        fromId === toId ||
        !pending.candidateCharacterIds?.includes(fromId) ||
        !pending.secondaryCharacterIds?.includes(toId)
      ) {
        throw new Error('流传事件必须指定 1 名有好感的来源角色和另 1 名不同的存活接收角色');
      }
      const fromChar = state.dayState.characters[fromId]!;
      const moved = Math.min(2, fromChar.goodwill);
      state = recordIncidentOutcome(state, day, incidentId, 'resolved');
      state = adjustCharacterToken(state, fromId, 'goodwill', -moved).state;
      state = adjustCharacterToken(state, toId, 'goodwill', moved).state;
      const pub = appendLog(
        state,
        'public',
        'incident',
        `事件「${incidentDef.nameZh}」发生：${getCharacterDef(fromId).nameZh} 的 ${moved} 点好感转移至 ${getCharacterDef(toId).nameZh}。`,
        { day, incidentId, outcome: 'resolved', fromId, toId, moved },
      );
      state = pub.state;
      events.push(pub.entry);
      break;
    }

    case 'butterfly_effect': {
      const targetId = params.targetCharacterId;
      const tokenType = params.tokenType;
      if (!targetId || !pending.candidateCharacterIds?.includes(targetId)) {
        throw new Error('蝴蝶效应事件必须选择与凶手同地的存活角色');
      }
      if (tokenType !== 'paranoia' && tokenType !== 'goodwill' && tokenType !== 'intrigue') {
        throw new Error('蝴蝶效应事件必须指定有效的指示物类型（paranoia / goodwill / intrigue）');
      }
      state = recordIncidentOutcome(state, day, incidentId, 'resolved');
      state = adjustCharacterToken(state, targetId, tokenType, 1).state;
      const pub = appendLog(
        state,
        'public',
        'incident',
        `事件「${incidentDef.nameZh}」发生：${getCharacterDef(targetId).nameZh} 增加了 1 点${formatTokenTypeZh(tokenType)}。`,
        { day, incidentId, outcome: 'resolved', targetId, tokenType },
      );
      state = pub.state;
      events.push(pub.entry);
      break;
    }

    default:
      throw new Error(`事件 ${incidentId} 不需要目标选择`);
  }

  const switchRes = enterSwitchLeaderPhase(state);
  return {
    state: switchRes.state,
    events: [...events, ...switchRes.events],
  };
}
