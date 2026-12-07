import {
  transferDeckOwnershipOnLeaderSwitch,
  type ActionCardId,
  type CharacterId,
  type DayPhase,
  type IncidentOutcome,
  type LocationId,
  type LossKind,
  type PlotId,
  type ProtagonistDeckId,
  type ProtagonistSeatId,
  type RoleId,
} from '@tragedy-looper/shared';
import {
  getActionCardDef,
  getCharacterDef,
  getLocationNameZh,
  getPlotDef,
  getRoleDef,
} from './catalog.js';
import {
  adjustCharacterToken,
  adjustLocationIntrigue,
  appendLog,
  failCurrentLoop,
  formatTargetZh,
  formatTokenTypeZh,
  getScheduledIncidentForDay,
  pushUndoSnapshot,
  withCharacterUpdate,
} from './helpers.js';
import type {
  ActionCardTarget,
  AuditLogEntry,
  EngineMatchState,
  ResolvedCardSnapshot,
  TokenType,
} from './types.js';

// ============================================================================
// GM Override 开关与安全一键撤销（Undo）
// ============================================================================

export function handleToggleGmOverride(
  state: EngineMatchState,
  actorSeat: string,
  enabled: boolean,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  if (actorSeat !== 'mastermind') {
    throw new Error('仅剧作家可切换 GM 手动修正模式');
  }
  const logged = appendLog(
    {
      ...state,
      gmOverrideEnabled: enabled,
    },
    'public',
    'gm_override',
    enabled ? '剧作家已开启 GM 手动修正模式。' : '剧作家已关闭 GM 手动修正模式。',
    { enabled },
  );
  return { state: logged.state, events: [logged.entry] };
}

export function handleUndo(
  state: EngineMatchState,
  actorSeat: string,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  if (actorSeat !== 'mastermind') {
    throw new Error('仅剧作家可执行撤销操作');
  }
  if (state.mode !== 'manual' && !state.gmOverrideEnabled) {
    throw new Error('仅人工主持模式或开启 GM 手动修正模式时支持一键撤销');
  }
  if (state.undoStack.length === 0) {
    throw new Error('当前没有可撤销的历史操作');
  }
  const lastSnapshot = state.undoStack[state.undoStack.length - 1]!;
  const restored: EngineMatchState = {
    ...state,
    loopState: lastSnapshot.loopState,
    dayState: lastSnapshot.dayState,
    undoStack: state.undoStack.slice(0, -1),
  };
  const logKind = state.mode === 'manual' ? 'manual' : 'gm_override';
  // 公开播报绝不透露剧作家私有细节，仅说明已撤销上一步手动/修正操作
  const logged = appendLog(
    restored,
    'public',
    logKind,
    `剧作家执行了一键撤销（回退：${lastSnapshot.label}）。`,
  );
  return { state: logged.state, events: [logged.entry] };
}

// ============================================================================
// Manual 轻量人工主持模式（共享 5 层状态、暗置/翻牌与 projectView 防泄密边界）
// ============================================================================

function requireManualMastermind(state: EngineMatchState, actorSeat: string): void {
  if (state.mode !== 'manual') {
    throw new Error('该操作仅在人工主持模式（manual）下可用');
  }
  if (actorSeat !== 'mastermind') {
    throw new Error('仅剧作家可执行人工主持台操作');
  }
}

export function handleManualRevealCards(
  initialState: EngineMatchState,
  actorSeat: string,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  requireManualMastermind(initialState, actorSeat);
  const state = pushUndoSnapshot(initialState, '统一翻开暗置牌');
  const revealed = state.dayState.placedCards.map((slot) => ({
    ...slot,
    faceUp: true,
  }));
  const summary = revealed
    .map((s) => `${s.ownerDeckId}:${getActionCardDef(s.cardId).nameZh}@${formatTargetZh(s.target)}`)
    .join('，');
  const logged = appendLog(
    {
      ...state,
      dayState: {
        ...state.dayState,
        phase: 'card_resolve',
        placedCards: revealed,
      },
    },
    'public',
    'manual',
    `剧作家统一翻开了桌面行动牌：${summary || '无'}。`,
  );
  return { state: logged.state, events: [logged.entry] };
}

export function handleManualClearCards(
  initialState: EngineMatchState,
  actorSeat: string,
  exhaustOncePerLoop = true,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  requireManualMastermind(initialState, actorSeat);
  const state = pushUndoSnapshot(initialState, '收牌并归档每轮限一次牌');
  const exhaustedSet = new Set<ActionCardId>(state.loopState.exhaustedCardIds);
  const snapshots: ResolvedCardSnapshot[] = [];

  for (const slot of state.dayState.placedCards) {
    const def = getActionCardDef(slot.cardId);
    const shouldExhaust = exhaustOncePerLoop && def.oncePerLoop;
    if (shouldExhaust) {
      exhaustedSet.add(slot.cardId);
    }
    snapshots.push({
      slotId: slot.slotId,
      ownerDeckId: slot.ownerDeckId,
      target: slot.target,
      cardId: slot.cardId,
      cardKind: def.kind,
      cancelled: false,
      exhausted: shouldExhaust,
    });
  }

  const logged = appendLog(
    {
      ...state,
      loopState: {
        ...state.loopState,
        exhaustedCardIds: Array.from(exhaustedSet),
      },
      dayState: {
        ...state.dayState,
        placedCards: [],
        lastResolvedCards: snapshots,
      },
    },
    'public',
    'manual',
    '剧作家已收回本回合桌面行动牌。',
  );
  return { state: logged.state, events: [logged.entry] };
}

export function handleManualMoveCharacter(
  initialState: EngineMatchState,
  actorSeat: string,
  characterId: CharacterId,
  locationId: LocationId,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  requireManualMastermind(initialState, actorSeat);
  const existing = initialState.dayState.characters[characterId];
  if (!existing) {
    throw new Error(`角色 ${characterId} 不在当前对局出场名单中`);
  }
  const pushed = pushUndoSnapshot(initialState, `移动角色 ${getCharacterDef(characterId).nameZh}`);
  const moved = withCharacterUpdate(pushed, characterId, (c) => ({
    ...c,
    onBoard: true,
    location: locationId,
  }));
  const logged = appendLog(
    moved,
    'public',
    'manual',
    `${getCharacterDef(characterId).nameZh} 移动至${getLocationNameZh(locationId)}。`,
    { characterId, from: existing.location, to: locationId },
  );
  return { state: logged.state, events: [logged.entry] };
}

export function handleManualAdjustToken(
  initialState: EngineMatchState,
  actorSeat: string,
  target: ActionCardTarget,
  tokenType: TokenType,
  delta: number,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  requireManualMastermind(initialState, actorSeat);
  const pushed = pushUndoSnapshot(initialState, `调整${formatTargetZh(target)}的${formatTokenTypeZh(tokenType)}`);

  if (target.kind === 'location') {
    if (tokenType !== 'intrigue') {
      throw new Error('地点版图仅支持调整阴谋（intrigue）指示物');
    }
    const adj = adjustLocationIntrigue(pushed, target.locationId, delta);
    const logged = appendLog(
      adj.state,
      'public',
      'manual',
      `${getLocationNameZh(target.locationId)} 的阴谋${delta >= 0 ? `+${delta}` : `${delta}`}（当前：${adj.newValue}）。`,
      { locationId: target.locationId, tokenType, delta, newValue: adj.newValue },
    );
    return { state: logged.state, events: [logged.entry] };
  }

  const adj = adjustCharacterToken(pushed, target.characterId, tokenType, delta);
  const logged = appendLog(
    adj.state,
    'public',
    'manual',
    `${getCharacterDef(target.characterId).nameZh} 的${formatTokenTypeZh(tokenType)}${delta >= 0 ? `+${delta}` : `${delta}`}（当前：${adj.newValue}）。`,
    { characterId: target.characterId, tokenType, delta, newValue: adj.newValue },
  );
  return { state: logged.state, events: [logged.entry] };
}

export function handleManualSetCharacterAlive(
  initialState: EngineMatchState,
  actorSeat: string,
  characterId: CharacterId,
  alive: boolean,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  requireManualMastermind(initialState, actorSeat);
  const pushed = pushUndoSnapshot(
    initialState,
    `变更 ${getCharacterDef(characterId).nameZh} 生死状态`,
  );
  const updated = withCharacterUpdate(pushed, characterId, (c) => ({ ...c, alive }));
  const logged = appendLog(
    updated,
    'public',
    'manual',
    alive
      ? `${getCharacterDef(characterId).nameZh} 恢复为存活状态。`
      : `${getCharacterDef(characterId).nameZh} 标记为死亡（尸体横置）。`,
    { characterId, alive },
  );
  return { state: logged.state, events: [logged.entry] };
}

export function handleManualSetCharacterMarker(
  initialState: EngineMatchState,
  actorSeat: string,
  params: {
    readonly characterId: CharacterId;
    readonly extraGuardMarker?: boolean;
    readonly forbiddenLocationsRevoked?: boolean;
    readonly incidentSuppressedThisLoop?: boolean;
  },
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  requireManualMastermind(initialState, actorSeat);
  const pushed = pushUndoSnapshot(
    initialState,
    `更新 ${getCharacterDef(params.characterId).nameZh} 特殊标记`,
  );
  const updated = withCharacterUpdate(pushed, params.characterId, (c) => ({
    ...c,
    ...(params.extraGuardMarker !== undefined ? { extraGuardMarker: params.extraGuardMarker } : {}),
    ...(params.forbiddenLocationsRevoked !== undefined
      ? { forbiddenLocationsRevoked: params.forbiddenLocationsRevoked }
      : {}),
    ...(params.incidentSuppressedThisLoop !== undefined
      ? { incidentSuppressedThisLoop: params.incidentSuppressedThisLoop }
      : {}),
  }));
  const logged = appendLog(
    updated,
    'public',
    'manual',
    `已更新 ${getCharacterDef(params.characterId).nameZh} 的盘面状态标记。`,
    { characterId: params.characterId },
  );
  return { state: logged.state, events: [logged.entry] };
}

export function handleManualSetPhase(
  initialState: EngineMatchState,
  actorSeat: string,
  params: {
    readonly phase: DayPhase;
    readonly day?: number;
    readonly leaderSeat?: ProtagonistSeatId;
    readonly transferDeckId?: ProtagonistDeckId;
  },
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  requireManualMastermind(initialState, actorSeat);
  const pushed = pushUndoSnapshot(initialState, `切换阶段至 ${params.phase}`);
  const nextDay = params.day ?? pushed.dayState.currentDay;
  if (nextDay < 1 || nextDay > pushed.loopState.daysPerLoop) {
    throw new Error(`天数必须在 1 至 ${pushed.loopState.daysPerLoop} 之间`);
  }
  const prevLeader = pushed.dayState.leaderSeat;
  const nextLeader = params.leaderSeat ?? prevLeader;
  const nextOwnership =
    nextLeader !== prevLeader
      ? transferDeckOwnershipOnLeaderSwitch(
          pushed.playerCount,
          pushed.dayState.deckOwnership,
          prevLeader,
          nextLeader,
          params.transferDeckId,
        )
      : pushed.dayState.deckOwnership;

  const updated: EngineMatchState = {
    ...pushed,
    dayState: {
      ...pushed.dayState,
      currentDay: nextDay,
      phase: params.phase,
      leaderSeat: nextLeader,
      deckOwnership: nextOwnership,
    },
  };
  const logged = appendLog(
    updated,
    'public',
    'manual',
    `剧作家将流程推进至：第 ${nextDay} 天 · ${params.phase}（领袖：${nextLeader}）。`,
    { day: nextDay, phase: params.phase, leaderSeat: nextLeader },
  );
  return { state: logged.state, events: [logged.entry] };
}

export function handleManualSetIncidentOutcome(
  initialState: EngineMatchState,
  actorSeat: string,
  day: number,
  outcome: IncidentOutcome,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  requireManualMastermind(initialState, actorSeat);
  const scheduled = getScheduledIncidentForDay(initialState.secretScenario, day);
  if (!scheduled) {
    throw new Error(`第 ${day} 天没有预定事件`);
  }
  const pushed = pushUndoSnapshot(initialState, `记录第 ${day} 天事件结果`);
  const updated: EngineMatchState = {
    ...pushed,
    dayState: {
      ...pushed.dayState,
      incidentRecords: {
        ...pushed.dayState.incidentRecords,
        [day]: { day, incidentId: scheduled.incidentId, outcome },
      },
    },
  };
  const logged = appendLog(
    updated,
    'public',
    'incident',
    `第 ${day} 天事件状态已记录为：${outcome}。`,
    { day, incidentId: scheduled.incidentId, outcome },
  );
  return { state: logged.state, events: [logged.entry] };
}

export function handleManualRevealInfo(
  initialState: EngineMatchState,
  actorSeat: string,
  params: {
    readonly revealRole?: { readonly characterId: CharacterId; readonly roleId: RoleId };
    readonly revealSubplotId?: PlotId;
    readonly revealIncidentCulprit?: { readonly day: number; readonly culpritId: CharacterId };
  },
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  requireManualMastermind(initialState, actorSeat);
  let state = pushUndoSnapshot(initialState, '公开机密信息');
  const events: AuditLogEntry[] = [];

  if (params.revealRole) {
    const { characterId, roleId } = params.revealRole;
    state = {
      ...state,
      loopState: {
        ...state.loopState,
        revealedRoles: {
          ...state.loopState.revealedRoles,
          [characterId]: roleId,
        },
      },
    };
    const logged = appendLog(
      state,
      'public',
      'announcement',
      `公开身份：${getCharacterDef(characterId).nameZh} 为「${getRoleDef(roleId).nameZh}」。`,
      { characterId, roleId },
    );
    state = logged.state;
    events.push(logged.entry);
  }

  if (params.revealSubplotId) {
    const subplotId = params.revealSubplotId;
    const nextSubplots = state.loopState.revealedSubplots.includes(subplotId)
      ? state.loopState.revealedSubplots
      : [...state.loopState.revealedSubplots, subplotId];
    state = {
      ...state,
      loopState: {
        ...state.loopState,
        revealedSubplots: nextSubplots,
      },
    };
    const logged = appendLog(
      state,
      'public',
      'announcement',
      `公开支线：「${getPlotDef(subplotId).nameZh}」。`,
      { subplotId },
    );
    state = logged.state;
    events.push(logged.entry);
  }

  if (params.revealIncidentCulprit) {
    const { day, culpritId } = params.revealIncidentCulprit;
    state = {
      ...state,
      loopState: {
        ...state.loopState,
        revealedIncidentCulprits: {
          ...state.loopState.revealedIncidentCulprits,
          [day]: culpritId,
        },
      },
    };
    const logged = appendLog(
      state,
      'public',
      'announcement',
      `公开第 ${day} 天事件犯人：${getCharacterDef(culpritId).nameZh}。`,
      { day, culpritId },
    );
    state = logged.state;
    events.push(logged.entry);
  }

  return { state, events };
}

export function handleManualEndLoop(
  initialState: EngineMatchState,
  actorSeat: string,
  outcome: 'protagonists_win' | LossKind,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  requireManualMastermind(initialState, actorSeat);
  const pushed = pushUndoSnapshot(initialState, `结束第 ${initialState.loopState.currentLoop} 轮回`);

  if (outcome === 'protagonists_win') {
    const summary = {
      loop: pushed.loopState.currentLoop,
      endedOnDay: pushed.dayState.currentDay,
      outcome: 'protagonists_win' as const,
      incidentRecords: Object.values(pushed.dayState.incidentRecords).sort((a, b) => a.day - b.day),
    };
    const nextState: EngineMatchState = {
      ...pushed,
      loopState: {
        ...pushed.loopState,
        status: 'protagonists_win',
        loopHistory: [...pushed.loopState.loopHistory, summary],
      },
    };
    const logged = appendLog(
      nextState,
      'public',
      'loop',
      `剧作家宣告第 ${pushed.loopState.currentLoop} 轮回主角团获胜！`,
    );
    return { state: logged.state, events: [logged.entry] };
  }

  return failCurrentLoop(pushed, outcome, '剧作家在人工主持模式下宣告本轮回失败');
}

export function handleManualLog(
  initialState: EngineMatchState,
  actorSeat: string,
  visibility: 'public' | 'mastermind_only',
  message: string,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  requireManualMastermind(initialState, actorSeat);
  const logged = appendLog(initialState, visibility, 'manual', message);
  return { state: logged.state, events: [logged.entry] };
}

// ============================================================================
// Auto 模式 GM 手动修正（gmOverrideEnabled === true，强制记入 gm_override 审计日志并入撤销栈）
// ============================================================================

function requireGmOverride(state: EngineMatchState, actorSeat: string): void {
  if (actorSeat !== 'mastermind') {
    throw new Error('仅剧作家可执行 GM 手动修正操作');
  }
  if (!state.gmOverrideEnabled) {
    throw new Error('请先开启 GM 手动修正模式（toggle_gm_override）后再执行修正');
  }
}

export function handleGmOverrideMoveCharacter(
  initialState: EngineMatchState,
  actorSeat: string,
  characterId: CharacterId,
  locationId: LocationId,
  reason?: string,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  requireGmOverride(initialState, actorSeat);
  const existing = initialState.dayState.characters[characterId];
  if (!existing) {
    throw new Error(`角色 ${characterId} 不在当前对局出场名单中`);
  }
  const pushed = pushUndoSnapshot(initialState, `GM修正：移动 ${getCharacterDef(characterId).nameZh}`);
  const moved = withCharacterUpdate(pushed, characterId, (c) => ({
    ...c,
    onBoard: true,
    location: locationId,
  }));
  const suffix = reason ? `（备注：${reason}）` : '';
  const logged = appendLog(
    moved,
    'public',
    'gm_override',
    `[GM修正] ${getCharacterDef(characterId).nameZh} 位置由${getLocationNameZh(existing.location)}调整至${getLocationNameZh(locationId)}${suffix}。`,
    { characterId, from: existing.location, to: locationId },
  );
  return { state: logged.state, events: [logged.entry] };
}

export function handleGmOverrideAdjustToken(
  initialState: EngineMatchState,
  actorSeat: string,
  target: ActionCardTarget,
  tokenType: TokenType,
  delta: number,
  reason?: string,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  requireGmOverride(initialState, actorSeat);
  const pushed = pushUndoSnapshot(
    initialState,
    `GM修正：调整 ${formatTargetZh(target)} ${formatTokenTypeZh(tokenType)}`,
  );
  const suffix = reason ? `（备注：${reason}）` : '';

  if (target.kind === 'location') {
    if (tokenType !== 'intrigue') {
      throw new Error('地点版图仅支持调整阴谋（intrigue）指示物');
    }
    const adj = adjustLocationIntrigue(pushed, target.locationId, delta);
    const logged = appendLog(
      adj.state,
      'public',
      'gm_override',
      `[GM修正] ${getLocationNameZh(target.locationId)} 阴谋${delta >= 0 ? `+${delta}` : `${delta}`}（当前：${adj.newValue}）${suffix}。`,
      { locationId: target.locationId, tokenType, delta, newValue: adj.newValue },
    );
    return { state: logged.state, events: [logged.entry] };
  }

  const adj = adjustCharacterToken(pushed, target.characterId, tokenType, delta);
  const logged = appendLog(
    adj.state,
    'public',
    'gm_override',
    `[GM修正] ${getCharacterDef(target.characterId).nameZh} ${formatTokenTypeZh(tokenType)}${delta >= 0 ? `+${delta}` : `${delta}`}（当前：${adj.newValue}）${suffix}。`,
    { characterId: target.characterId, tokenType, delta, newValue: adj.newValue },
  );
  return { state: logged.state, events: [logged.entry] };
}

export function handleGmOverrideSetCharacterAlive(
  initialState: EngineMatchState,
  actorSeat: string,
  characterId: CharacterId,
  alive: boolean,
  reason?: string,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  requireGmOverride(initialState, actorSeat);
  const pushed = pushUndoSnapshot(
    initialState,
    `GM修正：设置 ${getCharacterDef(characterId).nameZh} 生死`,
  );
  const updated = withCharacterUpdate(pushed, characterId, (c) => ({ ...c, alive }));
  const suffix = reason ? `（备注：${reason}）` : '';
  const logged = appendLog(
    updated,
    'public',
    'gm_override',
    `[GM修正] ${getCharacterDef(characterId).nameZh} 调整为${alive ? '存活' : '死亡'}${suffix}。`,
    { characterId, alive },
  );
  return { state: logged.state, events: [logged.entry] };
}

export function handleGmOverrideSetMarker(
  initialState: EngineMatchState,
  actorSeat: string,
  params: {
    readonly characterId: CharacterId;
    readonly extraGuardMarker?: boolean;
    readonly forbiddenLocationsRevoked?: boolean;
    readonly incidentSuppressedThisLoop?: boolean;
    readonly reason?: string;
  },
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  requireGmOverride(initialState, actorSeat);
  const pushed = pushUndoSnapshot(
    initialState,
    `GM修正：设置 ${getCharacterDef(params.characterId).nameZh} 标记`,
  );
  const updated = withCharacterUpdate(pushed, params.characterId, (c) => ({
    ...c,
    ...(params.extraGuardMarker !== undefined ? { extraGuardMarker: params.extraGuardMarker } : {}),
    ...(params.forbiddenLocationsRevoked !== undefined
      ? { forbiddenLocationsRevoked: params.forbiddenLocationsRevoked }
      : {}),
    ...(params.incidentSuppressedThisLoop !== undefined
      ? { incidentSuppressedThisLoop: params.incidentSuppressedThisLoop }
      : {}),
  }));
  const suffix = params.reason ? `（备注：${params.reason}）` : '';
  const logged = appendLog(
    updated,
    'public',
    'gm_override',
    `[GM修正] 已调整 ${getCharacterDef(params.characterId).nameZh} 的特殊状态标记${suffix}。`,
    { characterId: params.characterId },
  );
  return { state: logged.state, events: [logged.entry] };
}

export function handleGmOverrideAnnounce(
  initialState: EngineMatchState,
  actorSeat: string,
  visibility: 'public' | 'mastermind_only',
  message: string,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  requireGmOverride(initialState, actorSeat);
  const logged = appendLog(initialState, visibility, 'gm_override', `[GM修正播报] ${message}`);
  return { state: logged.state, events: [logged.entry] };
}
