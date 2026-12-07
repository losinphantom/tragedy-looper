/**
 * 牌桌视图状态派生纯函数：只读取服务端下发的视角裁剪快照与公开静态目录，
 * 用于高亮合法落点、阶段提示、事件日程、能力候选与 R-10 防剧透检查。
 */
import type { CharacterAbilityDef, CharacterAbilityEffectCode } from '@tragedy-looper/content';
import type { RoomMember, RoomStateMessage } from '@tragedy-looper/protocol';
import {
  DAY_PHASES, DECK_IDS, LOCATION_IDS, PROTAGONIST_DECK_IDS, getActiveProtagonistSeats,
  type ActionCardId, type ActionCardKind, type CharacterId, type DayPhase, type DeckId, type IncidentId,
  type IncidentOutcome, type LocationId, type PlayerSeatId, type PlotId, type ProtagonistSeatId, type RoleId,
  type ViewerSeatId,
} from '@tragedy-looper/shared';
import { cardDef, characterDef, characterName, deckCards, plotDef, roleDef, tragedySet } from './catalog';
import { PHASE_LABELS, SEAT_LABELS } from './labels';
import type { ActionDraft, ActionType, AuditEntry, CardTarget, CharacterState, MatchView, PlacedCard } from './types';

export const isProtagonistSeat = (seat: ViewerSeatId): seat is ProtagonistSeatId =>
  seat === 'protagonist_1' || seat === 'protagonist_2' || seat === 'protagonist_3';

export const isProtagonistDeck = (deck: DeckId): boolean =>
  (PROTAGONIST_DECK_IDS as readonly DeckId[]).includes(deck);

export function phaseIndex(phase: DayPhase): number {
  return DAY_PHASES.indexOf(phase);
}

export function targetKey(target: CardTarget): string {
  return target.kind === 'character' ? `c:${target.characterId}` : `l:${target.locationId}`;
}

export function ownedDecks(view: MatchView): readonly DeckId[] {
  return DECK_IDS.filter((deck) => view.dayState.deckOwnership[deck] === view.viewerSeat);
}

/** 当前可以从哪些牌组出牌（严格以 legalActions 与 deckOwnership 为准） */
export function placeableDecks(view: MatchView): readonly DeckId[] {
  if (!view.legalActions.includes('place_card')) return [];
  const owned = ownedDecks(view).filter((deck) => (view.hands[deck].availableCardIds?.length ?? 0) > 0);
  if (view.mode === 'manual') return owned;
  if (view.dayState.phase === 'mastermind_play') return owned.filter((deck) => deck === 'mastermind');
  if (view.dayState.phase === 'protagonists_play') {
    const placed = new Set(view.dayState.placedCards.map((card) => card.ownerDeckId));
    return owned.filter((deck) => deck !== 'mastermind' && !placed.has(deck));
  }
  return [];
}

export type CardStatus = 'available' | 'placed' | 'exhausted' | 'removed' | 'unavailable';

export interface HandCard {
  readonly cardId: ActionCardId;
  readonly kind: ActionCardKind;
  readonly nameZh: string;
  readonly oncePerLoop: boolean;
  readonly status: CardStatus;
}

export function deckHand(view: MatchView, deckId: DeckId): readonly HandCard[] {
  const hand = view.hands[deckId];
  const available = new Set(hand.availableCardIds ?? []);
  const exhausted = new Set(hand.exhaustedCardIds);
  const removed = new Set(view.publicScript.removedMastermindCardIds);
  const placed = new Set(view.dayState.placedCards.flatMap((card) => card.cardId ? [card.cardId] : []));
  return deckCards(deckId).map((def) => ({
    cardId: def.id,
    kind: def.kind,
    nameZh: def.nameZh,
    oncePerLoop: def.oncePerLoop,
    status: removed.has(def.id) ? 'removed'
      : exhausted.has(def.id) ? 'exhausted'
        : placed.has(def.id) ? 'placed'
          : available.has(def.id) ? 'available' : 'unavailable',
  }));
}

export interface TargetCheck {
  readonly legal: boolean;
  readonly reason?: string;
  /** 合法但无规则效果（虚张声势） */
  readonly bluff: boolean;
}

export function checkCardTarget(view: MatchView, deckId: DeckId, cardId: ActionCardId, target: CardTarget): TargetCheck {
  const def = cardDef(cardId);
  if (target.kind === 'character') {
    const state = view.dayState.characters[target.characterId];
    if (!state || !state.onBoard) return { legal: false, reason: '角色尚未入场', bluff: false };
    if (!state.alive) return { legal: false, reason: '尸体不能放置行动牌', bluff: false };
  }
  if (view.mode === 'auto') {
    const key = targetKey(target);
    const sameTarget = view.dayState.placedCards.filter((card) => targetKey(card.target) === key);
    if (deckId === 'mastermind' && sameTarget.some((card) => card.ownerDeckId === 'mastermind')) {
      return { legal: false, reason: '剧作家同一目标至多暗置 1 张', bluff: false };
    }
    if (deckId !== 'mastermind' && sameTarget.some((card) => isProtagonistDeck(card.ownerDeckId))) {
      return { legal: false, reason: '不可与其他主角牌组叠放在同一目标', bluff: false };
    }
  }
  const bluff = target.kind === 'location' ? !def.hasEffectOnLocation : !def.hasEffectOnCharacter;
  return { legal: true, bluff };
}

export function cardsOnTarget(view: MatchView, target: CardTarget): readonly PlacedCard[] {
  const key = targetKey(target);
  return view.dayState.placedCards.filter((card) => targetKey(card.target) === key);
}

/** 角色身上本视角已知牌面的类别（己方暗置或已翻开） */
export function knownKindsOn(view: MatchView, characterId: CharacterId): readonly ActionCardKind[] {
  return view.dayState.placedCards.flatMap((card) =>
    card.target.kind === 'character' && card.target.characterId === characterId && card.cardKind ? [card.cardKind] : []);
}

export function effectiveForbidden(characterId: CharacterId, state: CharacterState | undefined): readonly LocationId[] {
  if (state?.forbiddenLocationsRevoked) return [];
  return characterDef(characterId)?.forbiddenLocations ?? [];
}

export function isPanicked(characterId: CharacterId, state: CharacterState): boolean {
  return state.paranoia >= (characterDef(characterId)?.paranoiaLimit ?? Number.POSITIVE_INFINITY);
}

export function charactersAt(view: MatchView, location: LocationId): readonly CharacterState[] {
  return view.publicScript.castCharacterIds
    .map((id) => view.dayState.characters[id])
    .filter((state): state is CharacterState => state !== undefined && state.onBoard && state.location === location);
}

/** 尚未入场（延迟进场）的角色 */
export function offBoardCharacters(view: MatchView): readonly CharacterId[] {
  return view.publicScript.castCharacterIds.filter((id) => !view.dayState.characters[id]?.onBoard);
}

// ============================================================================
// 事件日程（Data Bar 与剧作家控制台共用）
// ============================================================================

export interface IncidentScheduleRow {
  readonly day: number;
  readonly incidentId: IncidentId;
  readonly outcome?: IncidentOutcome;
  readonly isToday: boolean;
  readonly isPast: boolean;
  /** 仅剧作家视角存在 */
  readonly culpritId?: CharacterId;
}

export function incidentSchedule(view: MatchView): readonly IncidentScheduleRow[] {
  const culprits = new Map(view.secretScenario?.scheduledIncidents.map((inc) => [inc.day, inc.culpritId]) ?? []);
  const today = view.dayState.currentDay;
  return [...view.publicScript.scheduledIncidents]
    .sort((a, b) => a.day - b.day)
    .map((inc) => {
      const outcome = view.dayState.incidentRecords[inc.day]?.outcome;
      const culpritId = culprits.get(inc.day);
      return {
        day: inc.day,
        incidentId: inc.incidentId,
        isToday: inc.day === today,
        isPast: inc.day < today || outcome !== undefined,
        ...(outcome !== undefined ? { outcome } : {}),
        ...(culpritId !== undefined ? { culpritId } : {}),
      };
    });
}

// ============================================================================
// 回合与阶段状态（中立播报：非剧作家视角绝不暗示隐藏决策内容）
// ============================================================================

const FLOW_ACTIONS: ReadonlySet<ActionType> = new Set<ActionType>([
  'choose_henchman_location', 'place_card', 'resolve_cultist_forbid_intrigue', 'use_mastermind_ability',
  'end_mastermind_abilities', 'request_goodwill_ability', 'respond_goodwill_refusal', 'informer_select_subplot',
  'end_goodwill_abilities', 'resolve_incident_choice', 'transfer_deck_to_next_leader', 'choose_serial_killer_order',
  'resolve_day_end_ability', 'start_next_loop', 'enter_final_guess', 'submit_final_guess', 'submit_final_guess_character',
]);

/** 当前是否轮到本座位推进流程 */
export function isMyTurn(view: MatchView): boolean {
  if (view.mode === 'manual') return false;
  return view.legalActions.some((action) => FLOW_ACTIONS.has(action));
}

const PENDING_LABELS: Readonly<Record<string, string>> = {
  choose_henchman_location: '选择「手下」本轮回初始地点',
  cultist_ignore_forbid_intrigue: '决定是否忽略阴谋禁止',
  resolve_goodwill_refusal: '裁定领袖申请的好感能力',
  informer_reveal_subplot: '选择 1 条支线公开',
  resolve_incident_choice: '选择事件结算目标',
  choose_serial_killer_order: '决定夜间强制击杀顺序',
  resolve_day_end_optional: '决定夜间可选能力',
};

export interface TurnStatus {
  readonly actor: PlayerSeatId | 'protagonists' | 'none';
  readonly text: string;
  readonly mine: boolean;
}

export function turnStatus(view: MatchView): TurnStatus {
  const mine = isMyTurn(view);
  const { loopState, dayState } = view;
  if (loopState.status === 'protagonists_win') return { actor: 'none', text: '主角团打破惨剧轮回，获得最终胜利', mine: false };
  if (loopState.status === 'mastermind_win') return { actor: 'none', text: '剧作家达成惨剧，获得最终胜利', mine: false };
  if (loopState.status === 'time_spiral') {
    return view.mode === 'manual'
      ? { actor: 'mastermind', text: '轮回间隙：等待剧作家开启下一轮回', mine: view.legalActions.includes('start_next_loop') }
      : { actor: 'protagonists', text: '轮回间隙：主角团决定进入下一轮回或最终推理', mine };
  }
  if (loopState.status === 'final_guess') return { actor: 'protagonists', text: '最终推理：主角团指认全部角色身份', mine };
  if (view.mode === 'manual') {
    return { actor: 'mastermind', text: `人工主持 · ${PHASE_LABELS[dayState.phase].full}`, mine: false };
  }
  const pending = dayState.pendingDecision;
  if (pending) {
    if (pending.kind === 'waiting_for_mastermind') {
      return { actor: 'mastermind', text: '等待剧作家处理当前阶段', mine: false };
    }
    if (pending.kind === 'transfer_deck_to_next_leader') {
      return {
        actor: pending.actorSeat,
        text: `${SEAT_LABELS[pending.actorSeat]} 向新领袖 ${SEAT_LABELS[pending.nextLeaderSeat]} 移交 1 副牌组`,
        mine,
      };
    }
    return { actor: 'mastermind', text: `剧作家：${PENDING_LABELS[pending.kind] ?? '处理待决事项'}`, mine };
  }
  switch (dayState.phase) {
    case 'mastermind_play': {
      const placed = dayState.placedCards.filter((card) => card.ownerDeckId === 'mastermind').length;
      return { actor: 'mastermind', text: `剧作家暗置行动牌（${placed} / 3）`, mine };
    }
    case 'protagonists_play': {
      const seat = dayState.activeProtagonistTurnSeat;
      return { actor: seat ?? 'protagonists', text: `${seat ? SEAT_LABELS[seat] : '主角'} 暗置行动牌`, mine };
    }
    case 'mastermind_abilities':
      return { actor: 'mastermind', text: '剧作家能力阶段', mine };
    case 'goodwill_abilities':
      return { actor: dayState.leaderSeat, text: `领袖 ${SEAT_LABELS[dayState.leaderSeat]} 发动好感能力`, mine };
    default:
      return { actor: 'none', text: PHASE_LABELS[dayState.phase].full, mine };
  }
}

// ============================================================================
// 大厅等待室就绪度
// ============================================================================

export interface SeatReadiness {
  readonly seat: PlayerSeatId;
  readonly member?: RoomMember;
  readonly status: 'empty' | 'offline' | 'not_ready' | 'ready';
}

export function lobbySeats(room: RoomStateMessage): readonly SeatReadiness[] {
  const seats: PlayerSeatId[] = ['mastermind', ...getActiveProtagonistSeats(room.config.playerCount)];
  return seats.map((seat) => {
    const member = room.members.find((candidate) => candidate.seat === seat);
    if (!member) return { seat, status: 'empty' };
    return { seat, member, status: !member.online ? 'offline' : member.ready ? 'ready' : 'not_ready' };
  });
}

export function lobbyBlockers(room: RoomStateMessage): readonly string[] {
  return lobbySeats(room).flatMap((entry) => {
    const label = SEAT_LABELS[entry.seat];
    switch (entry.status) {
      case 'empty': return [`${label}席空缺`];
      case 'offline': return [`${label}（${entry.member?.displayName ?? ''}）离线`];
      case 'not_ready': return [`${label}（${entry.member?.displayName ?? ''}）未准备`];
      case 'ready': return [];
    }
  });
}

// ============================================================================
// 时间轴日志分组
// ============================================================================

export interface LogDayGroup {
  readonly day: number;
  readonly entries: readonly AuditEntry[];
}

export interface LogLoopGroup {
  readonly loop: number;
  readonly days: readonly LogDayGroup[];
}

export function groupAuditLog(entries: readonly AuditEntry[]): readonly LogLoopGroup[] {
  const loops = new Map<number, Map<number, AuditEntry[]>>();
  for (const entry of entries) {
    const days = loops.get(entry.loop) ?? new Map<number, AuditEntry[]>();
    loops.set(entry.loop, days);
    const list = days.get(entry.day) ?? [];
    days.set(entry.day, list);
    list.push(entry);
  }
  return [...loops.entries()]
    .sort(([a], [b]) => b - a)
    .map(([loop, days]) => ({
      loop,
      days: [...days.entries()].sort(([a], [b]) => b - a)
        .map(([day, list]) => ({ day, entries: [...list].sort((x, y) => y.seq - x.seq) })),
    }));
}

// ============================================================================
// R-10 防剧透播报检查
// ============================================================================

const SPOILER_WORDS = ['犯人', '凶手', '身份', '主线', '支线', '剧情', '因为', '导致', '由于'];

/** 返回公开播报中可能泄露来源（身份/剧情/凶手）的词语；空数组表示通过 */
export function spoilerTerms(message: string, roleIds: readonly RoleId[], plotIds: readonly PlotId[]): readonly string[] {
  const hits = new Set<string>();
  for (const roleId of roleIds) {
    if (roleId === 'person') continue;
    const name = roleDef(roleId)?.nameZh;
    if (name && message.includes(name)) hits.add(name);
  }
  for (const plotId of plotIds) {
    const name = plotDef(plotId)?.nameZh;
    if (name && message.includes(name)) hits.add(name);
  }
  for (const word of SPOILER_WORDS) if (message.includes(word)) hits.add(word);
  return [...hits];
}

// ============================================================================
// 剧作家能力阶段候选（仅剧作家视角存在 secretScenario 时可计算）
// ============================================================================

export type MastermindAbilityKind = Extract<
  ActionDraft, { type: 'use_mastermind_ability' }
>['abilityKind'];

export interface MastermindAbilityOption {
  readonly kind: MastermindAbilityKind;
  readonly sourceCharacterId?: CharacterId;
  readonly label: string;
  readonly detail: string;
  readonly targets: readonly CardTarget[];
  readonly needsDelta: boolean;
  readonly used: boolean;
}

function roleOf(view: MatchView, characterId: CharacterId): RoleId {
  return (view.secretScenario?.hiddenRolesByCharacter[characterId] as RoleId | undefined) ?? 'person';
}

function livingAt(view: MatchView, location: LocationId, exclude?: CharacterId): CardTarget[] {
  return charactersAt(view, location)
    .filter((state) => state.alive && state.characterId !== exclude)
    .map((state) => ({ kind: 'character', characterId: state.characterId }));
}

export function mastermindAbilityOptions(view: MatchView): readonly MastermindAbilityOption[] {
  const secret = view.secretScenario;
  if (!secret) return [];
  const used = new Set(view.dayState.usedMastermindAbilitiesToday ?? []);
  const options: MastermindAbilityOption[] = [];
  const living = (cid: CharacterId) => {
    const state = view.dayState.characters[cid];
    return state && state.onBoard && state.alive ? state : undefined;
  };
  for (const cid of secret.castCharacterIds) {
    const state = living(cid);
    if (!state) continue;
    const role = roleOf(view, cid);
    const coverLocations: LocationId[] = [state.location];
    if (cid === 'boss' && secret.bossTurf && secret.bossTurf !== state.location) coverLocations.push(secret.bossTurf);
    const coveredChars = coverLocations.flatMap((loc) => livingAt(view, loc));
    if (role === 'brain') {
      options.push({
        kind: 'brain', sourceCharacterId: cid, label: `幕后黑手 · ${characterName(cid)}`,
        detail: '同地点或同地角色 +1 阴谋',
        targets: [...coverLocations.map((loc): CardTarget => ({ kind: 'location', locationId: loc })), ...coveredChars],
        needsDelta: false, used: used.has(`brain:${cid}`),
      });
    }
    const factorActive = role === 'factor' && view.dayState.locationIntrigue.school >= 2;
    if (role === 'conspiracy_theorist' || factorActive) {
      const kind = role === 'conspiracy_theorist' ? 'conspiracy_theorist' : 'factor_conspiracy_theorist';
      options.push({
        kind, sourceCharacterId: cid,
        label: `${kind === 'conspiracy_theorist' ? '误导者' : '因子（误导者能力）'} · ${characterName(cid)}`,
        detail: '同地角色 +1 不安', targets: coveredChars, needsDelta: false, used: used.has(`${kind}:${cid}`),
      });
    }
  }
  if (secret.subplotIds.includes('an_unsettling_rumor')) {
    const key = 'plot:an_unsettling_rumor';
    options.push({
      kind: 'an_unsettling_rumor', label: '支线 · 不安的传闻', detail: '每轮回限 1 次：任意地点 +1 阴谋',
      targets: LOCATION_IDS.map((loc) => ({ kind: 'location', locationId: loc })), needsDelta: false,
      used: view.loopState.usedOncePerLoopAbilities.includes(key) || used.has(key),
    });
  }
  const doctor = living('doctor');
  if (doctor && secret.castCharacterIds.includes('doctor')) {
    const refusal = roleDef(roleOf(view, 'doctor'))?.goodwillRefusal ?? 'none';
    if (refusal !== 'none' && doctor.goodwill >= 2) {
      options.push({
        kind: 'doctor_bidirectional', sourceCharacterId: 'doctor', label: '医生 · 双向好感能力',
        detail: '同地其他角色 ±1 不安（好感 ≥ 2 且具友好拒绝）', targets: livingAt(view, doctor.location, 'doctor'),
        needsDelta: true, used: used.has('doctor_bidirectional:doctor_adjust_paranoia'),
      });
    }
  }
  return options;
}

// ============================================================================
// 领袖好感能力候选与参数规格
// ============================================================================

export type GoodwillParam =
  | 'character' | 'location_or_character' | 'paranoia_delta' | 'recover_card' | 'incident_day' | 'subplot';

export function goodwillParams(effect: CharacterAbilityEffectCode): readonly GoodwillParam[] {
  switch (effect) {
    case 'adjust_paranoia_other_character_same_location': return ['character', 'paranoia_delta'];
    case 'remove_intrigue_same_location_or_character':
    case 'add_intrigue_same_location_or_character': return ['location_or_character'];
    case 'recover_once_per_loop_card_leader': return ['recover_card'];
    case 'reveal_incident_culprit_any':
    case 'reveal_incident_culprit_occurred_this_loop': return ['incident_day'];
    case 'reveal_other_active_subplot': return ['subplot'];
    case 'reveal_self_role':
    case 'remove_intrigue_shrine':
    case 'revoke_patient_forbidden_locations':
    case 'suppress_self_incidents_this_loop': return [];
    default: return ['character'];
  }
}

export interface GoodwillAbilityOption {
  readonly characterId: CharacterId;
  readonly ability: CharacterAbilityDef;
  readonly ready: boolean;
  readonly reason?: string;
}

export function goodwillAbilityOptions(view: MatchView): readonly GoodwillAbilityOption[] {
  const options: GoodwillAbilityOption[] = [];
  for (const cid of view.publicScript.castCharacterIds) {
    const state = view.dayState.characters[cid];
    if (!state || !state.onBoard || !state.alive) continue;
    for (const ability of characterDef(cid)?.abilities ?? []) {
      if (ability.kind !== 'active' || ability.goodwillRank === undefined) continue;
      let reason: string | undefined;
      if (state.goodwill < ability.goodwillRank) reason = `需 ${ability.goodwillRank} 好感`;
      else if (ability.minLoop !== undefined && view.loopState.currentLoop < ability.minLoop) reason = `第 ${ability.minLoop} 轮回起`;
      else if (ability.restrictedToLocations?.length && !ability.restrictedToLocations.includes(state.location)) reason = '地点不符';
      else if (state.usedGoodwillAbilitiesToday.includes(ability.id)) reason = '今日已用';
      else if ((ability.timesPerLoop ?? 0) >= 1 && view.loopState.usedOncePerLoopAbilities.includes(`${cid}:${ability.id}`)) reason = '本轮已用';
      options.push({ characterId: cid, ability, ready: reason === undefined, ...(reason ? { reason } : {}) });
    }
  }
  return options;
}

/** 好感能力目标角色候选（公开盘面可推导的范围，最终由服务端裁定） */
export function goodwillCharacterCandidates(
  view: MatchView, sourceId: CharacterId, effect: CharacterAbilityEffectCode,
): readonly CharacterId[] {
  const source = view.dayState.characters[sourceId];
  if (!source) return [];
  const onBoard = view.publicScript.castCharacterIds
    .map((id) => view.dayState.characters[id])
    .filter((state): state is CharacterState => state !== undefined && state.onBoard);
  const sameLoc = onBoard.filter((state) => state.location === source.location);
  const ids = (list: readonly CharacterState[]) => list.map((state) => state.characterId);
  switch (effect) {
    case 'remove_paranoia_other_student_same_location':
      return ids(sameLoc.filter((s) => s.alive && s.characterId !== sourceId && characterDef(s.characterId)?.traits.includes('student')));
    case 'add_goodwill_character_same_location':
    case 'reveal_role_character_same_location':
    case 'place_guard_marker_same_location':
    case 'remove_intrigue_same_location_or_character':
    case 'add_intrigue_same_location_or_character':
      return ids(sameLoc.filter((s) => s.alive));
    case 'remove_paranoia_panicked_other_same_location':
      return ids(sameLoc.filter((s) => s.alive && s.characterId !== sourceId && isPanicked(s.characterId, s)));
    case 'revive_corpse_same_location':
      return ids(sameLoc.filter((s) => !s.alive));
    case 'add_paranoia_other_character_any_location':
      return ids(onBoard.filter((s) => s.alive && s.characterId !== sourceId));
    case 'reveal_other_role_in_turf':
      return ids(onBoard.filter((s) => s.alive && s.characterId !== sourceId));
    default:
      return ids(sameLoc.filter((s) => s.alive && s.characterId !== sourceId));
  }
}

/** 剧集候选支线（情报贩子能力由领袖点名） */
export function candidateSubplots(view: MatchView): readonly PlotId[] {
  return tragedySet(view.publicScript.tragedySetId)?.subplotIds ?? [];
}
