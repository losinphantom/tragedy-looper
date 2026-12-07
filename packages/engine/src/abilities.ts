import type { CharacterAbilityEffectCode } from '@tragedy-looper/content';
import type { ActionCardId, CharacterId, LocationId, PlotId } from '@tragedy-looper/shared';
import {
  findCharacterAbility,
  getActionCardDef,
  getCharacterDef,
  getLocationNameZh,
  getPlotDef,
  getRoleDef,
  getTragedySetDef,
} from './catalog.js';
import {
  adjustCharacterToken,
  adjustLocationIntrigue,
  appendLog,
  getEffectiveTraits,
  getOriginalRole,
  getScheduledIncidentForDay,
  hasConspiracyTheoristAbility,
  hasPlot,
  isCharacterCoveredByMastermindRole,
  isLocationCoveredByMastermindRole,
  isPhysicallyInSameLocation,
  killCharacter,
  withCharacterUpdate,
} from './helpers.js';
import { enterIncidentsPhase } from './incidents.js';
import type {
  ActionCardTarget,
  AuditLogEntry,
  EngineMatchState,
  GoodwillAbilityRequest,
  MastermindAbilityKind,
} from './types.js';

// ============================================================================
// 步骤 ⑤ 剧作家能力阶段（Brain / Conspiracy Theorist / Factor / An Unsettling Rumor / 医生双向好感）
// ============================================================================

export function handleUseMastermindAbility(
  initialState: EngineMatchState,
  actorSeat: string,
  params: {
    readonly abilityKind: MastermindAbilityKind;
    readonly sourceCharacterId?: CharacterId;
    readonly target: ActionCardTarget;
    readonly paranoiaDelta?: 1 | -1;
  },
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  if (actorSeat !== 'mastermind') {
    throw new Error('仅剧作家可发动剧作家能力');
  }
  if (initialState.dayState.phase !== 'mastermind_abilities') {
    throw new Error('当前不在剧作家能力阶段');
  }
  if (initialState.dayState.pendingDecision) {
    throw new Error('请先完成当前待决操作');
  }

  let state = initialState;
  const events: AuditLogEntry[] = [];

  if (params.abilityKind === 'an_unsettling_rumor') {
    if (!hasPlot(state.secretScenario, 'an_unsettling_rumor')) {
      throw new Error('当前剧本未启用支线「令人不安的谣言」');
    }
    const onceKey = 'plot:an_unsettling_rumor';
    if (state.loopState.usedOncePerLoopAbilities.includes(onceKey)) {
      throw new Error('支线「令人不安的谣言」能力本轮回已使用过');
    }
    if (params.target.kind !== 'location') {
      throw new Error('支线「令人不安的谣言」只能对地点放置 1 点阴谋');
    }
    const locId = params.target.locationId;
    state = adjustLocationIntrigue(state, locId, 1).state;
    state = {
      ...state,
      loopState: {
        ...state.loopState,
        usedOncePerLoopAbilities: [...state.loopState.usedOncePerLoopAbilities, onceKey],
      },
      dayState: {
        ...state.dayState,
        usedMastermindAbilitiesToday: [...state.dayState.usedMastermindAbilitiesToday, onceKey],
      },
    };
    const pub = appendLog(
      state,
      'public',
      'announcement',
      `${getLocationNameZh(locId)} 增加了 1 点阴谋。`,
      { locationId: locId, tokenType: 'intrigue', delta: 1 },
    );
    state = pub.state;
    events.push(pub.entry);
    const priv = appendLog(
      state,
      'mastermind_only',
      'ability',
      `发动支线「令人不安的谣言」（每轮1次）：${getLocationNameZh(locId)} +1 阴谋。`,
    );
    return { state: priv.state, events: [...events, priv.entry] };
  }

  if (params.abilityKind === 'doctor_bidirectional') {
    // 实图定案：医生双向好感要求「具友好拒绝身份（optional 或 mandatory）且自身 goodwill >= 2」
    const doc = state.dayState.characters.doctor;
    if (!doc || !doc.onBoard || !doc.alive) {
      throw new Error('医生当前未在场或已死亡，无法发动医生双向好感能力');
    }
    const docAbilityDef = getCharacterDef('doctor').abilities.find(
      (ab) => ab.mastermindUsableCondition !== undefined,
    );
    const cond = docAbilityDef?.mastermindUsableCondition;
    const minGoodwill = cond?.minGoodwill ?? 2;

    const docRole = getOriginalRole(state.secretScenario, 'doctor');
    const docRoleDef = getRoleDef(docRole);
    if ((cond?.requiresGoodwillRefusal ?? true) && docRoleDef.goodwillRefusal === 'none') {
      throw new Error('医生当前身份不具备好感拒绝，无法发动双向好感能力');
    }
    if (doc.goodwill < minGoodwill) {
      throw new Error(`医生当前好感为 ${doc.goodwill}，需至少 ${minGoodwill} 点好感才可由剧作家发动`);
    }
    const usedKey = 'doctor_bidirectional:doctor_adjust_paranoia';
    if (state.dayState.usedMastermindAbilitiesToday.includes(usedKey)) {
      throw new Error('医生双向好感能力当日已发动过');
    }
    if (params.target.kind !== 'character') {
      throw new Error('医生 2 心能力的目标必须是同区域自身以外的 1 名存活角色');
    }
    const targetId = params.target.characterId;
    if (targetId === 'doctor') {
      throw new Error('医生双向好感能力只能作用于同区域自身以外的角色');
    }
    const targetChar = state.dayState.characters[targetId];
    if (!targetChar || !targetChar.onBoard || !targetChar.alive) {
      throw new Error('目标角色不在场或已死亡');
    }
    if (!isPhysicallyInSameLocation(state, 'doctor', targetId)) {
      throw new Error('目标角色与医生不在同一地点');
    }
    const delta: 1 | -1 = params.paranoiaDelta ?? 1;
    const adj = adjustCharacterToken(state, targetId, 'paranoia', delta);
    state = {
      ...adj.state,
      dayState: {
        ...adj.state.dayState,
        usedMastermindAbilitiesToday: [...adj.state.dayState.usedMastermindAbilitiesToday, usedKey],
      },
    };
    const targetName = getCharacterDef(targetId).nameZh;
    const pub = appendLog(
      state,
      'public',
      'announcement',
      delta > 0 ? `${targetName} 增加了 1 点不安。` : `${targetName} 减少了 1 点不安。`,
      { characterId: targetId, tokenType: 'paranoia', delta },
    );
    state = pub.state;
    events.push(pub.entry);
    const priv = appendLog(
      state,
      'mastermind_only',
      'ability',
      `剧作家触发医生双向好感能力（好感≥${minGoodwill}且具友好拒绝）：${targetName} ${delta > 0 ? '+1' : '-1'} 不安。`,
    );
    return { state: priv.state, events: [...events, priv.entry] };
  }

  // 以下为隐藏身份剧作家能力（brain / conspiracy_theorist / factor_conspiracy_theorist）
  // 语义 9：当大人物持有该身份时，可视作处于领地或实际位置
  const sourceId = resolveMastermindAbilitySource(state, params.abilityKind, params.sourceCharacterId);
  const usedKey = `${params.abilityKind}:${sourceId}`;
  if (state.dayState.usedMastermindAbilitiesToday.includes(usedKey)) {
    throw new Error(`${getCharacterDef(sourceId).nameZh} 的该剧作家能力当日已发动过`);
  }

  if (params.abilityKind === 'brain') {
    if (params.target.kind === 'location') {
      const locId = params.target.locationId;
      if (!isLocationCoveredByMastermindRole(state, sourceId, locId)) {
        throw new Error('幕后黑手只能对所在地点（或大人物领地）放置阴谋');
      }
      state = adjustLocationIntrigue(state, locId, 1).state;
      state = {
        ...state,
        dayState: {
          ...state.dayState,
          usedMastermindAbilitiesToday: [...state.dayState.usedMastermindAbilitiesToday, usedKey],
        },
      };
      const pub = appendLog(
        state,
        'public',
        'announcement',
        `${getLocationNameZh(locId)} 增加了 1 点阴谋。`,
        { locationId: locId, tokenType: 'intrigue', delta: 1 },
      );
      state = pub.state;
      events.push(pub.entry);
      const priv = appendLog(
        state,
        'mastermind_only',
        'ability',
        `幕后黑手（${getCharacterDef(sourceId).nameZh}）发动能力：${getLocationNameZh(locId)} +1 阴谋。`,
      );
      return { state: priv.state, events: [...events, priv.entry] };
    }

    const targetId = params.target.characterId;
    const targetChar = state.dayState.characters[targetId];
    if (!targetChar || !targetChar.onBoard || !targetChar.alive) {
      throw new Error('目标角色不在场或已死亡');
    }
    if (!isCharacterCoveredByMastermindRole(state, sourceId, targetId)) {
      throw new Error('幕后黑手只能对同地（或大人物领地内）存活角色放置阴谋');
    }
    state = adjustCharacterToken(state, targetId, 'intrigue', 1).state;
    state = {
      ...state,
      dayState: {
        ...state.dayState,
        usedMastermindAbilitiesToday: [...state.dayState.usedMastermindAbilitiesToday, usedKey],
      },
    };
    const targetName = getCharacterDef(targetId).nameZh;
    const pub = appendLog(
      state,
      'public',
      'announcement',
      `${targetName} 增加了 1 点阴谋。`,
      { characterId: targetId, tokenType: 'intrigue', delta: 1 },
    );
    state = pub.state;
    events.push(pub.entry);
    const priv = appendLog(
      state,
      'mastermind_only',
      'ability',
      `幕后黑手（${getCharacterDef(sourceId).nameZh}）发动能力：${targetName} +1 阴谋。`,
    );
    return { state: priv.state, events: [...events, priv.entry] };
  }

  // conspiracy_theorist 或 factor_conspiracy_theorist
  if (params.target.kind !== 'character') {
    throw new Error('误导者能力只能对同地存活角色放置不安');
  }
  const targetId = params.target.characterId;
  const targetChar = state.dayState.characters[targetId];
  if (!targetChar || !targetChar.onBoard || !targetChar.alive) {
    throw new Error('目标角色不在场或已死亡');
  }
  if (!isCharacterCoveredByMastermindRole(state, sourceId, targetId)) {
    throw new Error('目标角色不在发动者所在地点（或大人物领地）');
  }
  state = adjustCharacterToken(state, targetId, 'paranoia', 1).state;
  state = {
    ...state,
    dayState: {
      ...state.dayState,
      usedMastermindAbilitiesToday: [...state.dayState.usedMastermindAbilitiesToday, usedKey],
    },
  };
  const targetName = getCharacterDef(targetId).nameZh;
  const pub = appendLog(
    state,
    'public',
    'announcement',
    `${targetName} 增加了 1 点不安。`,
    { characterId: targetId, tokenType: 'paranoia', delta: 1 },
  );
  state = pub.state;
  events.push(pub.entry);
  const roleLabel =
    params.abilityKind === 'factor_conspiracy_theorist'
      ? '因子（学校阴谋≥2获误导者能力）'
      : '误导者';
  const priv = appendLog(
    state,
    'mastermind_only',
    'ability',
    `${roleLabel}（${getCharacterDef(sourceId).nameZh}）发动能力：${targetName} +1 不安。`,
  );
  return { state: priv.state, events: [...events, priv.entry] };
}

function resolveMastermindAbilitySource(
  state: EngineMatchState,
  abilityKind: 'brain' | 'conspiracy_theorist' | 'factor_conspiracy_theorist',
  explicitSource?: CharacterId,
): CharacterId {
  const candidates = state.secretScenario.castCharacterIds.filter((cid) => {
    const c = state.dayState.characters[cid];
    if (!c || !c.onBoard || !c.alive) return false;
    const role = getOriginalRole(state.secretScenario, cid);
    if (abilityKind === 'brain') return role === 'brain';
    if (abilityKind === 'conspiracy_theorist') return role === 'conspiracy_theorist';
    return role === 'factor' && hasConspiracyTheoristAbility(state, cid);
  });

  if (explicitSource) {
    if (!candidates.includes(explicitSource)) {
      throw new Error(`角色 ${getCharacterDef(explicitSource).nameZh} 当前不具备该剧作家能力`);
    }
    return explicitSource;
  }
  if (candidates.length === 1 && candidates[0] !== undefined) {
    return candidates[0];
  }
  if (candidates.length === 0) {
    throw new Error('当前场上没有可发动该能力的存活角色');
  }
  throw new Error('场上存在多名可发动该能力的角色，请明确指定 sourceCharacterId');
}

export function handleEndMastermindAbilities(
  initialState: EngineMatchState,
  actorSeat: string,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  if (actorSeat !== 'mastermind') {
    throw new Error('仅剧作家可结束剧作家能力阶段');
  }
  if (initialState.dayState.phase !== 'mastermind_abilities') {
    throw new Error('当前不在剧作家能力阶段');
  }
  if (initialState.dayState.pendingDecision) {
    throw new Error('请先完成当前待决操作');
  }

  const nextState: EngineMatchState = {
    ...initialState,
    dayState: {
      ...initialState.dayState,
      phase: 'goodwill_abilities',
    },
  };
  const logged = appendLog(
    nextState,
    'public',
    'system',
    `剧作家能力阶段结束，进入好感能力阶段（由领袖 ${nextState.dayState.leaderSeat} 操作）。`,
  );
  return { state: logged.state, events: [logged.entry] };
}

// ============================================================================
// 步骤 ⑥ 领袖发动角色好感能力（严格按 @tragedy-looper/content 效果码与实图口径执行）
// ============================================================================

export function handleRequestGoodwillAbility(
  initialState: EngineMatchState,
  actorSeat: string,
  request: GoodwillAbilityRequest,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  if (initialState.dayState.phase !== 'goodwill_abilities') {
    throw new Error('当前不在好感能力阶段');
  }
  if (initialState.dayState.pendingDecision) {
    throw new Error('请先等待当前好感能力裁定完成');
  }
  if (actorSeat !== initialState.dayState.leaderSeat) {
    throw new Error(`仅当日领袖（${initialState.dayState.leaderSeat}）可发动角色好感能力`);
  }

  const charState = initialState.dayState.characters[request.characterId];
  if (!charState || !charState.onBoard || !charState.alive) {
    throw new Error('目标角色不在场或已死亡，无法发动好感能力');
  }

  const charDef = getCharacterDef(request.characterId);
  const abilityDef = findCharacterAbility(request.characterId, request.abilityId);
  if (!abilityDef || abilityDef.goodwillRank === undefined) {
    throw new Error(`角色 ${charDef.nameZh} 没有名为 ${request.abilityId} 的主动好感能力`);
  }

  // 1. 好感阈值、轮回下限、地点限制、当日/每轮次数校验（全部数据驱动自 @tragedy-looper/content）
  if (charState.goodwill < abilityDef.goodwillRank) {
    throw new Error(
      `${charDef.nameZh} 当前好感为 ${charState.goodwill}，未达到发动所需 ${abilityDef.goodwillRank} 心`,
    );
  }
  if (abilityDef.minLoop !== undefined && initialState.loopState.currentLoop < abilityDef.minLoop) {
    throw new Error(
      `${charDef.nameZh} 的该能力需从第 ${abilityDef.minLoop} 轮回起才可发动（当前第 ${initialState.loopState.currentLoop} 轮回）`,
    );
  }
  if (abilityDef.restrictedToLocations && abilityDef.restrictedToLocations.length > 0) {
    if (!abilityDef.restrictedToLocations.includes(charState.location)) {
      const names = abilityDef.restrictedToLocations.map((l) => getLocationNameZh(l)).join('或');
      throw new Error(`${charDef.nameZh} 的该能力仅限在${names}发动`);
    }
  }
  if (charState.usedGoodwillAbilitiesToday.includes(abilityDef.id)) {
    throw new Error(`${charDef.nameZh} 的能力当日已使用过`);
  }
  const onceKey = `${request.characterId}:${abilityDef.id}`;
  const isOncePerLoop = (abilityDef.timesPerLoop ?? 0) >= 1;
  if (isOncePerLoop && initialState.loopState.usedOncePerLoopAbilities.includes(onceKey)) {
    throw new Error(`${charDef.nameZh} 的该能力本轮回已使用过（每轮限 ${abilityDef.timesPerLoop} 次）`);
  }

  // 2. 在裁定拒绝前先校验目标参数合法性（避免非法参数误消耗次数）
  validateGoodwillRequestParams(initialState, request, abilityDef.effectCode);

  // 3. 语义 10：无论最终批准或拒绝，均立即消耗当日/每轮使用次数，且绝不消耗好感指示物
  let state = withCharacterUpdate(initialState, request.characterId, (c) => ({
    ...c,
    usedGoodwillAbilitiesToday: [...c.usedGoodwillAbilitiesToday, abilityDef.id],
  }));
  if (isOncePerLoop) {
    state = {
      ...state,
      loopState: {
        ...state.loopState,
        usedOncePerLoopAbilities: [...state.loopState.usedOncePerLoopAbilities, onceKey],
      },
    };
  }

  const events: AuditLogEntry[] = [];
  const reqLog = appendLog(
    state,
    'public',
    'ability',
    `领袖请求发动 ${charDef.nameZh} 的好感能力（${abilityDef.goodwillRank} 心）。`,
    { characterId: request.characterId, abilityId: abilityDef.id },
  );
  state = reqLog.state;
  events.push(reqLog.entry);

  // 4. 好感拒绝（Goodwill Refusal）判定
  if (abilityDef.immuneToGoodwillRefusal) {
    const execRes = executeGoodwillAbilityEffect(state, request, abilityDef.effectCode);
    return { state: execRes.state, events: [...events, ...execRes.events] };
  }

  const role = getOriginalRole(state.secretScenario, request.characterId);
  const refusal = getRoleDef(role).goodwillRefusal;

  if (state.strictMastermindConfirm) {
    state = {
      ...state,
      dayState: {
        ...state.dayState,
        pendingDecision: {
          kind: 'resolve_goodwill_refusal',
          actorSeat: 'mastermind',
          request,
          canAccept: refusal !== 'mandatory',
          canRefuse: refusal !== 'none',
        },
      },
    };
    return { state, events };
  }

  if (refusal === 'none') {
    const execRes = executeGoodwillAbilityEffect(state, request, abilityDef.effectCode);
    return { state: execRes.state, events: [...events, ...execRes.events] };
  }

  if (refusal === 'mandatory') {
    const pubRefuse = appendLog(
      state,
      'public',
      'announcement',
      `${charDef.nameZh} 的好感能力被拒绝（未生效）。`,
      { characterId: request.characterId, abilityId: abilityDef.id, refused: true },
    );
    state = pubRefuse.state;
    events.push(pubRefuse.entry);
    const privRefuse = appendLog(
      state,
      'mastermind_only',
      'ability',
      `因 ${charDef.nameZh} 身份为「${getRoleDef(role).nameZh}」（强制好感拒绝），该能力未生效。`,
    );
    return { state: privRefuse.state, events: [...events, privRefuse.entry] };
  }

  // optional 好感拒绝：交由剧作家选择接受或拒绝
  state = {
    ...state,
    dayState: {
      ...state.dayState,
      pendingDecision: {
        kind: 'resolve_goodwill_refusal',
        actorSeat: 'mastermind',
        request,
        canAccept: true,
        canRefuse: true,
      },
    },
  };
  const privPrompt = appendLog(
    state,
    'mastermind_only',
    'ability',
    `${charDef.nameZh} 身份为「${getRoleDef(role).nameZh}」（可选好感拒绝），等待剧作家决定是否拒绝。`,
  );
  return { state: privPrompt.state, events: [...events, privPrompt.entry] };
}

export function handleRespondGoodwillRefusal(
  initialState: EngineMatchState,
  actorSeat: string,
  accept: boolean,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  if (actorSeat !== 'mastermind') {
    throw new Error('仅剧作家可裁定好感能力是否生效');
  }
  const pending = initialState.dayState.pendingDecision;
  if (!pending || pending.kind !== 'resolve_goodwill_refusal') {
    throw new Error('当前没有待裁定的好感能力请求');
  }
  if (accept && !pending.canAccept) {
    throw new Error('该角色身份具有强制好感拒绝，必须拒绝此能力');
  }
  if (!accept && !pending.canRefuse) {
    throw new Error('该角色身份不具备好感拒绝，必须允许此能力生效');
  }

  const { pendingDecision: _cleared, ...restDay } = initialState.dayState;
  const state: EngineMatchState = {
    ...initialState,
    dayState: restDay,
  };
  const charDef = getCharacterDef(pending.request.characterId);
  const abilityDef = findCharacterAbility(pending.request.characterId, pending.request.abilityId)!;

  if (!accept) {
    const role = getOriginalRole(state.secretScenario, pending.request.characterId);
    const pub = appendLog(
      state,
      'public',
      'announcement',
      `${charDef.nameZh} 的好感能力被拒绝（未生效）。`,
      { characterId: pending.request.characterId, abilityId: abilityDef.id, refused: true },
    );
    const priv = appendLog(
      pub.state,
      'mastermind_only',
      'ability',
      `剧作家选择拒绝 ${charDef.nameZh}（${getRoleDef(role).nameZh}）的好感能力。`,
    );
    return { state: priv.state, events: [pub.entry, priv.entry] };
  }

  return executeGoodwillAbilityEffect(state, pending.request, abilityDef.effectCode);
}

export function handleInformerSelectSubplot(
  initialState: EngineMatchState,
  actorSeat: string,
  revealedSubplotId: PlotId,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  if (actorSeat !== 'mastermind') {
    throw new Error('仅剧作家可为情报贩子能力选择公开的支线');
  }
  const pending = initialState.dayState.pendingDecision;
  if (!pending || pending.kind !== 'informer_reveal_subplot') {
    throw new Error('当前没有待决的情报贩子支线公开选择');
  }
  if (!pending.candidateSubplotIds.includes(revealedSubplotId)) {
    throw new Error('所选支线不在本局可公开的其他生效支线列表中');
  }

  const { pendingDecision: _cleared, ...restDay } = initialState.dayState;
  const nextSubplots = initialState.loopState.revealedSubplots.includes(revealedSubplotId)
    ? initialState.loopState.revealedSubplots
    : [...initialState.loopState.revealedSubplots, revealedSubplotId];

  const state: EngineMatchState = {
    ...initialState,
    loopState: {
      ...initialState.loopState,
      revealedSubplots: nextSubplots,
    },
    dayState: restDay,
  };
  const plotName = getPlotDef(revealedSubplotId).nameZh;
  const pub = appendLog(
    state,
    'public',
    'announcement',
    `情报贩子揭露了一条生效支线：「${plotName}」！`,
    { revealedSubplotId },
  );
  return { state: pub.state, events: [pub.entry] };
}

export function handleEndGoodwillAbilities(
  initialState: EngineMatchState,
  actorSeat: string,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  if (initialState.dayState.phase !== 'goodwill_abilities') {
    throw new Error('当前不在好感能力阶段');
  }
  if (initialState.dayState.pendingDecision) {
    throw new Error('请先完成当前好感能力裁定');
  }
  if (actorSeat !== initialState.dayState.leaderSeat) {
    throw new Error(`仅当日领袖（${initialState.dayState.leaderSeat}）可结束好感能力阶段`);
  }

  return enterIncidentsPhase(initialState);
}

// ============================================================================
// 好感能力参数校验与 18 名角色效果执行（按 CharacterAbilityEffectCode 精确分发）
// ============================================================================

function requireLivingSameLocationTarget(
  state: EngineMatchState,
  sourceId: CharacterId,
  targetId: CharacterId | undefined,
  options?: { readonly excludeSelf?: boolean; readonly requiredTrait?: 'student' },
): CharacterId {
  if (!targetId) {
    throw new Error('该好感能力必须指定目标角色 targetCharacterId');
  }
  if (options?.excludeSelf && targetId === sourceId) {
    throw new Error('该好感能力只能选择自身以外的其他角色');
  }
  const target = state.dayState.characters[targetId];
  if (!target || !target.onBoard || !target.alive) {
    throw new Error('目标角色不在场或已死亡');
  }
  if (!isPhysicallyInSameLocation(state, sourceId, targetId)) {
    throw new Error('目标角色与发动者不在同一地点');
  }
  if (options?.requiredTrait && !getEffectiveTraits(state, targetId).includes(options.requiredTrait)) {
    throw new Error(`目标角色不具备「${options.requiredTrait}」特征标签`);
  }
  return targetId;
}

function validateGoodwillRequestParams(
  state: EngineMatchState,
  req: GoodwillAbilityRequest,
  effectCode: CharacterAbilityEffectCode,
): void {
  switch (effectCode) {
    case 'remove_paranoia_other_student_same_location': {
      // 男学生 / 女学生 2 心：同区自身以外学生 -1 不安
      requireLivingSameLocationTarget(state, req.characterId, req.targetCharacterId, {
        excludeSelf: true,
        requiredTrait: 'student',
      });
      return;
    }
    case 'add_goodwill_character_same_location':
    case 'reveal_role_character_same_location':
    case 'place_guard_marker_same_location': {
      // 大小姐 3 心 / 巫女 5 心 / 刑警 5 心守护标记：同区任意存活角色（含自身）
      requireLivingSameLocationTarget(state, req.characterId, req.targetCharacterId);
      return;
    }
    case 'kill_other_character_same_location':
    case 'remove_paranoia_other_character_same_location':
    case 'add_goodwill_other_character_same_location': {
      // 异世界人 4 心 / 偶像 3 心 / 偶像 4 心：同区自身以外存活角色
      requireLivingSameLocationTarget(state, req.characterId, req.targetCharacterId, {
        excludeSelf: true,
      });
      return;
    }
    case 'adjust_paranoia_other_character_same_location': {
      // 医生 2 心：同区自身以外存活角色 ±1 不安
      requireLivingSameLocationTarget(state, req.characterId, req.targetCharacterId, {
        excludeSelf: true,
      });
      if (req.paranoiaDelta !== 1 && req.paranoiaDelta !== -1) {
        throw new Error('医生 2 心能力必须指定 paranoiaDelta 为 1 或 -1');
      }
      return;
    }
    case 'remove_paranoia_panicked_other_same_location': {
      // 护士 2 心：同区自身以外发狂角色 -1 不安
      const targetId = requireLivingSameLocationTarget(
        state,
        req.characterId,
        req.targetCharacterId,
        { excludeSelf: true },
      );
      const target = state.dayState.characters[targetId]!;
      const limit = getCharacterDef(targetId).paranoiaLimit;
      if (target.paranoia < limit) {
        throw new Error(`护士能力只能作用于发狂角色（当前不安 ${target.paranoia} < 上限 ${limit}）`);
      }
      return;
    }
    case 'revive_corpse_same_location': {
      if (!req.targetCharacterId) {
        throw new Error('异世界人复活能力必须指定目标尸体 targetCharacterId');
      }
      const target = state.dayState.characters[req.targetCharacterId];
      if (!target || !target.onBoard || target.alive) {
        throw new Error('异世界人复活能力的目标必须是已死亡的尸体');
      }
      if (!isPhysicallyInSameLocation(state, req.characterId, req.targetCharacterId)) {
        throw new Error('目标尸体与异世界人不在同一地点');
      }
      return;
    }
    case 'recover_once_per_loop_card_leader': {
      const cardId = req.recoverCardId;
      if (!cardId) {
        throw new Error('班长能力必须指定要回收的已耗尽行动牌 recoverCardId');
      }
      if (!state.loopState.exhaustedCardIds.includes(cardId)) {
        throw new Error('指定的行动牌当前未处于耗尽状态');
      }
      const cardDef = getActionCardDef(cardId);
      if (state.dayState.deckOwnership[cardDef.deckId] !== state.dayState.leaderSeat) {
        throw new Error('班长能力只能回收当前领袖所控制牌组的已耗尽牌');
      }
      return;
    }
    case 'reveal_incident_culprit_any': {
      if (req.incidentDay === undefined) {
        throw new Error('神格查凶能力必须指定预定事件日 incidentDay');
      }
      if (!getScheduledIncidentForDay(state.secretScenario, req.incidentDay)) {
        throw new Error(`第 ${req.incidentDay} 天没有预定事件`);
      }
      return;
    }
    case 'reveal_incident_culprit_occurred_this_loop': {
      if (req.incidentDay === undefined) {
        throw new Error('刑警查凶能力必须指定事件日 incidentDay');
      }
      const rec = state.dayState.incidentRecords[req.incidentDay];
      if (!rec || rec.outcome === 'not_triggered') {
        throw new Error(`第 ${req.incidentDay} 天在本轮回未发生事件，刑警无法调查`);
      }
      return;
    }
    case 'remove_intrigue_same_location_or_character':
    case 'add_intrigue_same_location_or_character': {
      if (req.targetCharacterId) {
        requireLivingSameLocationTarget(state, req.characterId, req.targetCharacterId);
        return;
      }
      const sourceLoc = state.dayState.characters[req.characterId]!.location;
      const locId = req.targetLocationId ?? sourceLoc;
      if (locId !== sourceLoc) {
        throw new Error('目标地点与发动者不在同一区域');
      }
      return;
    }
    case 'add_paranoia_other_character_any_location': {
      if (!req.targetCharacterId || req.targetCharacterId === req.characterId) {
        throw new Error('媒体记者不安能力必须指定自身以外的其他存活角色');
      }
      const target = state.dayState.characters[req.targetCharacterId];
      if (!target || !target.onBoard || !target.alive) {
        throw new Error('目标角色不在场或已死亡');
      }
      return;
    }
    case 'reveal_other_active_subplot': {
      const named = req.namedSubplotId;
      if (!named) {
        throw new Error('情报贩子能力必须由领袖指定一个支线名 namedSubplotId');
      }
      const tragedySet = getTragedySetDef(state.secretScenario.tragedySetId);
      if (!tragedySet.subplotIds.includes(named)) {
        throw new Error(`支线 ${named} 不属于当前剧集的候选支线列表`);
      }
      return;
    }
    case 'reveal_other_role_in_turf': {
      const turf = state.secretScenario.bossTurf;
      if (!turf) {
        throw new Error('当前剧本未设定大人物领地');
      }
      if (!req.targetCharacterId || req.targetCharacterId === req.characterId) {
        throw new Error('大人物 5 心能力必须指定领地内自身以外的 1 名存活角色');
      }
      const target = state.dayState.characters[req.targetCharacterId];
      if (!target || !target.onBoard || !target.alive) {
        throw new Error('目标角色不在场或已死亡');
      }
      if (target.location !== turf) {
        throw new Error(`目标角色不在大人物的领地（${getLocationNameZh(turf)}）中`);
      }
      return;
    }
    case 'reveal_self_role':
    case 'remove_intrigue_shrine':
    case 'revoke_patient_forbidden_locations':
    case 'suppress_self_incidents_this_loop':
      return;
    case 'mystery_boy_plotless_role':
    case 'godly_being_delayed_entry':
    case 'boss_turf_presence':
    case 'henchman_choose_start_location_each_loop':
      throw new Error('被动能力不能作为主动好感能力发动');
  }
}

function executeGoodwillAbilityEffect(
  initialState: EngineMatchState,
  req: GoodwillAbilityRequest,
  effectCode: CharacterAbilityEffectCode,
): { readonly state: EngineMatchState; readonly events: readonly AuditLogEntry[] } {
  let state = initialState;

  switch (effectCode) {
    case 'remove_paranoia_other_student_same_location':
    case 'remove_paranoia_other_character_same_location':
    case 'remove_paranoia_panicked_other_same_location': {
      const targetId = req.targetCharacterId!;
      const adj = adjustCharacterToken(state, targetId, 'paranoia', -1);
      const logged = appendLog(
        adj.state,
        'public',
        'announcement',
        `${getCharacterDef(targetId).nameZh} 减少了 1 点不安（当前：${adj.newValue}）。`,
        { characterId: targetId, tokenType: 'paranoia', delta: -1 },
      );
      return { state: logged.state, events: [logged.entry] };
    }

    case 'add_goodwill_character_same_location':
    case 'add_goodwill_other_character_same_location': {
      const targetId = req.targetCharacterId!;
      const adj = adjustCharacterToken(state, targetId, 'goodwill', 1);
      const logged = appendLog(
        adj.state,
        'public',
        'announcement',
        `${getCharacterDef(targetId).nameZh} 增加了 1 点好感（当前：${adj.newValue}）。`,
        { characterId: targetId, tokenType: 'goodwill', delta: 1 },
      );
      return { state: logged.state, events: [logged.entry] };
    }

    case 'recover_once_per_loop_card_leader': {
      const cardId = req.recoverCardId as ActionCardId;
      const nextExhausted = state.loopState.exhaustedCardIds.filter((id) => id !== cardId);
      state = {
        ...state,
        loopState: {
          ...state.loopState,
          exhaustedCardIds: nextExhausted,
        },
      };
      const logged = appendLog(
        state,
        'public',
        'announcement',
        `领袖通过班长能力回收了已耗尽的行动牌「${getActionCardDef(cardId).nameZh}」。`,
        { recoverCardId: cardId },
      );
      return { state: logged.state, events: [logged.entry] };
    }

    case 'reveal_self_role': {
      const role = getOriginalRole(state.secretScenario, req.characterId);
      state = {
        ...state,
        loopState: {
          ...state.loopState,
          revealedRoles: {
            ...state.loopState.revealedRoles,
            [req.characterId]: role,
          },
        },
      };
      const logged = appendLog(
        state,
        'public',
        'announcement',
        `${getCharacterDef(req.characterId).nameZh} 公开了自身真实身份：「${getRoleDef(role).nameZh}」！`,
        { characterId: req.characterId, roleId: role },
      );
      return { state: logged.state, events: [logged.entry] };
    }

    case 'remove_intrigue_shrine': {
      const adj = adjustLocationIntrigue(state, 'shrine', -1);
      const logged = appendLog(
        adj.state,
        'public',
        'announcement',
        `神社减少了 1 点阴谋（当前：${adj.newValue}）。`,
        { locationId: 'shrine', tokenType: 'intrigue', delta: -1 },
      );
      return { state: logged.state, events: [logged.entry] };
    }

    case 'reveal_role_character_same_location':
    case 'reveal_other_role_in_turf': {
      const targetId = req.targetCharacterId!;
      const role = getOriginalRole(state.secretScenario, targetId);
      state = {
        ...state,
        loopState: {
          ...state.loopState,
          revealedRoles: {
            ...state.loopState.revealedRoles,
            [targetId]: role,
          },
        },
      };
      const logged = appendLog(
        state,
        'public',
        'announcement',
        `${getCharacterDef(targetId).nameZh} 的真实身份被公开为：「${getRoleDef(role).nameZh}」！`,
        { characterId: targetId, roleId: role },
      );
      return { state: logged.state, events: [logged.entry] };
    }

    case 'kill_other_character_same_location': {
      const targetId = req.targetCharacterId!;
      const killRes = killCharacter(state, targetId, { causeSecret: '异世界人 4 心好感能力击杀' });
      return { state: killRes.state, events: killRes.events };
    }

    case 'revive_corpse_same_location': {
      const targetId = req.targetCharacterId!;
      state = withCharacterUpdate(state, targetId, (c) => ({
        ...c,
        alive: true,
      }));
      const logged = appendLog(
        state,
        'public',
        'announcement',
        `${getCharacterDef(targetId).nameZh} 被异世界人复活，重新恢复为存活状态！`,
        { characterId: targetId, revived: true },
      );
      return { state: logged.state, events: [logged.entry] };
    }

    case 'reveal_incident_culprit_any':
    case 'reveal_incident_culprit_occurred_this_loop': {
      const day = req.incidentDay!;
      const inc = getScheduledIncidentForDay(state.secretScenario, day)!;
      state = {
        ...state,
        loopState: {
          ...state.loopState,
          revealedIncidentCulprits: {
            ...state.loopState.revealedIncidentCulprits,
            [day]: inc.culpritId,
          },
        },
      };
      const logged = appendLog(
        state,
        'public',
        'announcement',
        `第 ${day} 天事件的犯人被查明为：${getCharacterDef(inc.culpritId).nameZh}！`,
        { day, culpritId: inc.culpritId },
      );
      return { state: logged.state, events: [logged.entry] };
    }

    case 'remove_intrigue_same_location_or_character': {
      if (req.targetCharacterId) {
        const adj = adjustCharacterToken(state, req.targetCharacterId, 'intrigue', -1);
        const logged = appendLog(
          adj.state,
          'public',
          'announcement',
          `${getCharacterDef(req.targetCharacterId).nameZh} 减少了 1 点阴谋（当前：${adj.newValue}）。`,
          { characterId: req.targetCharacterId, tokenType: 'intrigue', delta: -1 },
        );
        return { state: logged.state, events: [logged.entry] };
      }
      const locId: LocationId =
        req.targetLocationId ?? state.dayState.characters[req.characterId]!.location;
      const adj = adjustLocationIntrigue(state, locId, -1);
      const logged = appendLog(
        adj.state,
        'public',
        'announcement',
        `${getLocationNameZh(locId)} 减少了 1 点阴谋（当前：${adj.newValue}）。`,
        { locationId: locId, tokenType: 'intrigue', delta: -1 },
      );
      return { state: logged.state, events: [logged.entry] };
    }

    case 'add_intrigue_same_location_or_character': {
      if (req.targetCharacterId) {
        const adj = adjustCharacterToken(state, req.targetCharacterId, 'intrigue', 1);
        const logged = appendLog(
          adj.state,
          'public',
          'announcement',
          `${getCharacterDef(req.targetCharacterId).nameZh} 增加了 1 点阴谋（当前：${adj.newValue}）。`,
          { characterId: req.targetCharacterId, tokenType: 'intrigue', delta: 1 },
        );
        return { state: logged.state, events: [logged.entry] };
      }
      const locId: LocationId =
        req.targetLocationId ?? state.dayState.characters[req.characterId]!.location;
      const adj = adjustLocationIntrigue(state, locId, 1);
      const logged = appendLog(
        adj.state,
        'public',
        'announcement',
        `${getLocationNameZh(locId)} 增加了 1 点阴谋（当前：${adj.newValue}）。`,
        { locationId: locId, tokenType: 'intrigue', delta: 1 },
      );
      return { state: logged.state, events: [logged.entry] };
    }

    case 'place_guard_marker_same_location': {
      const targetId = req.targetCharacterId!;
      state = withCharacterUpdate(state, targetId, (c) => ({
        ...c,
        extraGuardMarker: true,
      }));
      const logged = appendLog(
        state,
        'public',
        'announcement',
        `刑警为 ${getCharacterDef(targetId).nameZh} 放置了守护标记（可抵消一次死亡）。`,
        { characterId: targetId, extraGuardMarker: true },
      );
      return { state: logged.state, events: [logged.entry] };
    }

    case 'reveal_other_active_subplot': {
      const named = req.namedSubplotId!;
      const others = state.secretScenario.subplotIds.filter((id) => id !== named);
      if (others.length === 0) {
        const logged = appendLog(
          state,
          'public',
          'announcement',
          `领袖指定了支线「${getPlotDef(named).nameZh}」；本局不存在其他生效支线。`,
          { namedSubplotId: named, otherActiveSubplotsCount: 0 },
        );
        return { state: logged.state, events: [logged.entry] };
      }
      if (others.length === 1 && others[0] !== undefined) {
        const revealed = others[0];
        const nextSubplots = state.loopState.revealedSubplots.includes(revealed)
          ? state.loopState.revealedSubplots
          : [...state.loopState.revealedSubplots, revealed];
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
          `情报贩子揭露了另一条生效支线：「${getPlotDef(revealed).nameZh}」！`,
          { namedSubplotId: named, revealedSubplotId: revealed },
        );
        return { state: logged.state, events: [logged.entry] };
      }

      state = {
        ...state,
        dayState: {
          ...state.dayState,
          pendingDecision: {
            kind: 'informer_reveal_subplot',
            actorSeat: 'mastermind',
            namedSubplotId: named,
            candidateSubplotIds: others,
          },
        },
      };
      const priv = appendLog(
        state,
        'mastermind_only',
        'ability',
        '情报贩子生效：请剧作家从本局其他生效支线中选择 1 条公开给主角。',
      );
      return { state: priv.state, events: [priv.entry] };
    }

    case 'add_paranoia_other_character_any_location': {
      const targetId = req.targetCharacterId!;
      const adj = adjustCharacterToken(state, targetId, 'paranoia', 1);
      const logged = appendLog(
        adj.state,
        'public',
        'announcement',
        `${getCharacterDef(targetId).nameZh} 增加了 1 点不安（当前：${adj.newValue}）。`,
        { characterId: targetId, tokenType: 'paranoia', delta: 1 },
      );
      return { state: logged.state, events: [logged.entry] };
    }

    case 'adjust_paranoia_other_character_same_location': {
      const targetId = req.targetCharacterId!;
      const delta = req.paranoiaDelta!;
      const adj = adjustCharacterToken(state, targetId, 'paranoia', delta);
      const logged = appendLog(
        adj.state,
        'public',
        'announcement',
        `${getCharacterDef(targetId).nameZh} ${delta > 0 ? '增加了' : '减少了'} 1 点不安（当前：${adj.newValue}）。`,
        { characterId: targetId, tokenType: 'paranoia', delta },
      );
      return { state: logged.state, events: [logged.entry] };
    }

    case 'revoke_patient_forbidden_locations': {
      if (state.dayState.characters.patient) {
        state = withCharacterUpdate(state, 'patient', (c) => ({
          ...c,
          forbiddenLocationsRevoked: true,
        }));
      }
      const logged = appendLog(
        state,
        'public',
        'announcement',
        '医生开具了外出许可：入院患者在本轮回剩余时间内解除所有禁入区限制！',
        { characterId: 'patient', forbiddenLocationsRevoked: true },
      );
      return { state: logged.state, events: [logged.entry] };
    }

    case 'suppress_self_incidents_this_loop': {
      state = withCharacterUpdate(state, req.characterId, (c) => ({
        ...c,
        incidentSuppressedThisLoop: true,
      }));
      const logged = appendLog(
        state,
        'public',
        'announcement',
        `${getCharacterDef(req.characterId).nameZh} 在本轮回剩余时间内不会作为犯人触发事件。`,
        { characterId: req.characterId, incidentSuppressedThisLoop: true },
      );
      return { state: logged.state, events: [logged.entry] };
    }

    case 'mystery_boy_plotless_role':
    case 'godly_being_delayed_entry':
    case 'boss_turf_presence':
    case 'henchman_choose_start_location_each_loop':
      throw new Error('被动能力不能作为主动好感能力执行');
  }
}
