import type {
  AuditLogEntry, CharacterBoardState, DayEndOptionalOption, IncidentRecord, LoopState, LoopSummary,
  PendingDecision, ProjectedDayState, ProjectedDeckHandView, ProjectedMatchView, ProjectedPlacedActionCard,
  PublicPendingDecision, PublicScheduledIncident, PublicScriptSummary, ResolvedCardSnapshot,
  ScheduledIncident, SecretScenarioState,
} from '@tragedy-looper/engine';
import {
  ACTION_CARD_KINDS, MATCH_STATUSES, PLAYER_COUNTS, GAME_MODES, TABLE_TALK_MODES, VIEWER_SEAT_IDS,
  isActionCardId, isCharacterId, isIncidentId, isLocationId, isPlotId, isRoleId, isTragedySetId,
} from '@tragedy-looper/shared';
import {
  actionType, dayEndKind, deck, goodwillRequest, incidentOutcome, loopOutcome, phase,
  playerSeat, protagonistDeck, protagonistSeat, target, visibility,
} from './actions.js';
import { array, boolean, id, isObject, natural, oneOf, optional, positive, record, shape, union } from './validation.js';

export const viewerSeat = oneOf(VIEWER_SEAT_IDS);
export const mode = oneOf(GAME_MODES);
export const playerCount = oneOf(PLAYER_COUNTS);
export const tableTalk = oneOf(TABLE_TALK_MODES);

const string = (value: unknown) => typeof value === 'string';
const index = (value: unknown) => typeof value === 'string' && /^[1-9][0-9]*$/.test(value) && positive(Number(value));
const scheduled = { day: positive, incidentId: isIncidentId };
const scenario = {
  scriptId: id, tragedySetId: isTragedySetId, castCharacterIds: array(isCharacterId),
  entersOnLoopByCharacter: record(isCharacterId, positive), bossTurf: optional(isLocationId),
  removedMastermindCardIds: array(isActionCardId), specialRules: array(string),
};
const publicScript = shape<PublicScriptSummary>({
  ...scenario, allowFinalGuess: boolean, maxLoops: positive, daysPerLoop: positive,
  scheduledIncidents: array(shape<PublicScheduledIncident>(scheduled)),
});
const secretScenario = shape<SecretScenarioState>({
  ...scenario, mainPlotId: isPlotId, subplotIds: array(isPlotId),
  hiddenRolesByCharacter: record(isCharacterId, isRoleId),
  initialLocationOverrides: optional(record(isCharacterId, isLocationId)),
  scheduledIncidents: array(shape<ScheduledIncident>({ ...scheduled, culpritId: isCharacterId })),
  incidentCulpritsByDay: record(index, isCharacterId),
});

const incident = shape<IncidentRecord>({ ...scheduled, outcome: incidentOutcome });
const roleMap = record(isCharacterId, isRoleId);
const loop = shape<LoopState>({
  currentLoop: positive, maxLoops: positive, daysPerLoop: positive, status: oneOf(MATCH_STATUSES),
  revealedRoles: roleMap, revealedSubplots: array(isPlotId), revealedIncidentCulprits: record(index, isCharacterId),
  exhaustedCardIds: array(isActionCardId), usedOncePerLoopAbilities: array(id),
  previousLoopGoodwillCharacterIds: array(isCharacterId),
  henchmanStartLocationByLoop: record(index, isLocationId),
  loopHistory: array(shape<LoopSummary>({
    loop: positive, endedOnDay: positive, outcome: loopOutcome, incidentRecords: array(incident),
  })),
  finalGuessConfirmedRoles: roleMap,
});

const transfer = shape<Extract<PendingDecision, { kind: 'transfer_deck_to_next_leader' }>>({
  kind: oneOf(['transfer_deck_to_next_leader']), actorSeat: protagonistSeat, nextLeaderSeat: protagonistSeat,
  transferableDeckIds: array(protagonistDeck),
});
const publicPending = union(transfer, shape<Extract<PublicPendingDecision, { kind: 'waiting_for_mastermind' }>>({
  kind: oneOf(['waiting_for_mastermind']), phase,
}));
type PrivatePending<K extends PendingDecision['kind']> = Extract<PendingDecision, { kind: K }>;
const mastermind = { actorSeat: oneOf(['mastermind']) };
const optionalNightEffect = union(
  shape<Extract<DayEndOptionalOption, { kind: 'killer_kill_key_person' }>>({
    kind: oneOf(['killer_kill_key_person']), sourceCharacterId: isCharacterId, targetCharacterId: isCharacterId,
  }),
  shape<Exclude<DayEndOptionalOption, { kind: 'killer_kill_key_person' }>>({
    kind: (value) => value !== 'killer_kill_key_person' && dayEndKind(value),
    sourceCharacterId: isCharacterId,
  }),
);
const pending = union(
  transfer,
  shape<PrivatePending<'choose_henchman_location'>>({
    ...mastermind, kind: oneOf(['choose_henchman_location']), allowedLocations: array(isLocationId),
  }),
  shape<PrivatePending<'cultist_ignore_forbid_intrigue'>>({
    ...mastermind, kind: oneOf(['cultist_ignore_forbid_intrigue']),
    cultistCharacterId: isCharacterId, affectedLocation: isLocationId,
  }),
  shape<PrivatePending<'resolve_goodwill_refusal'>>({
    ...mastermind, kind: oneOf(['resolve_goodwill_refusal']), request: goodwillRequest,
    canAccept: boolean, canRefuse: boolean,
  }),
  shape<PrivatePending<'informer_reveal_subplot'>>({
    ...mastermind, kind: oneOf(['informer_reveal_subplot']),
    namedSubplotId: isPlotId, candidateSubplotIds: array(isPlotId),
  }),
  shape<PrivatePending<'resolve_incident_choice'>>({
    ...mastermind, kind: oneOf(['resolve_incident_choice']), day: positive, incidentId: isIncidentId,
    culpritId: isCharacterId, candidateCharacterIds: optional(array(isCharacterId)),
    secondaryCharacterIds: optional(array(isCharacterId)), candidateLocations: optional(array(isLocationId)),
  }),
  shape<PrivatePending<'choose_serial_killer_order'>>({
    ...mastermind, kind: oneOf(['choose_serial_killer_order']),
    candidateSerialKillers: array(shape({ characterId: isCharacterId, victimId: isCharacterId })),
  }),
  shape<PrivatePending<'resolve_day_end_optional'>>({
    ...mastermind, kind: oneOf(['resolve_day_end_optional']), options: array(optionalNightEffect),
  }),
);

const character = shape<CharacterBoardState>({
  characterId: isCharacterId, onBoard: boolean, alive: boolean, location: isLocationId,
  paranoia: natural, goodwill: natural, intrigue: natural, extraGuardMarker: boolean,
  forbiddenLocationsRevoked: boolean, incidentSuppressedThisLoop: boolean, usedGoodwillAbilitiesToday: array(id),
});
const slot = { slotId: id, ownerDeckId: deck, target };
const card = { cardId: isActionCardId, cardKind: oneOf(ACTION_CARD_KINDS) };
const placed = shape<ProjectedPlacedActionCard>({
  ...slot, faceUp: boolean, cardId: optional(card.cardId), cardKind: optional(card.cardKind),
});
const resolved = shape<ResolvedCardSnapshot>({
  ...slot, ...card, cancelled: boolean, exhausted: boolean,
});
const day = shape<ProjectedDayState>({
  currentDay: positive, phase, leaderSeat: protagonistSeat, activeProtagonistTurnSeat: optional(protagonistSeat),
  deckOwnership: shape({ mastermind: oneOf(['mastermind']), deck_0: protagonistSeat, deck_1: protagonistSeat, deck_2: protagonistSeat }),
  locationIntrigue: shape({ hospital: natural, shrine: natural, city: natural, school: natural }),
  characters: record(isCharacterId, character), placedCards: array(placed), lastResolvedCards: array(resolved),
  incidentRecords: record(index, incident), pendingDecision: optional(union(pending, publicPending)),
  usedMastermindAbilitiesToday: optional(array(id)),
});
const hand = shape<ProjectedDeckHandView>({
  deckId: deck, ownerSeat: playerSeat, availableCount: natural, exhaustedCardIds: array(isActionCardId),
  availableCardIds: optional(array(isActionCardId)),
});
const audit = shape<AuditLogEntry>({
  seq: positive, loop: positive, day: positive, phase, visibility,
  kind: oneOf(['system', 'announcement', 'action', 'ability', 'incident', 'loop', 'gm_override', 'manual']),
  message: string, payload: optional(isObject),
});
const matchView = shape<ProjectedMatchView>({
  matchId: id, viewerSeat, mode, playerCount, tableTalk, gmOverrideEnabled: boolean, publicScript,
  secretScenario: optional(secretScenario), loopState: loop, dayState: day,
  hands: shape({ mastermind: hand, deck_0: hand, deck_1: hand, deck_2: hand }),
  auditLog: array(audit), canUndo: boolean, legalActions: array(actionType),
});

/** 校验视角相关的字段确实存在或缺省，避免客户端接受串席快照。 */
export function projectedView(value: unknown): boolean {
  if (!matchView(value)) return false;
  const view = value as ProjectedMatchView;
  const isMastermind = view.viewerSeat === 'mastermind';
  if (isMastermind !== (view.secretScenario !== undefined)) return false;
  if (!isMastermind && (view.dayState.usedMastermindAbilitiesToday !== undefined || view.canUndo ||
    view.auditLog.some((entry) => entry.visibility !== 'public') ||
    (view.dayState.pendingDecision !== undefined && !publicPending(view.dayState.pendingDecision)))) {
    return false;
  }
  if (isMastermind && view.dayState.pendingDecision !== undefined && !pending(view.dayState.pendingDecision)) return false;
  return Object.entries(view.hands).every(([deckId, hand]) =>
    deckId === hand.deckId && view.dayState.deckOwnership[hand.deckId] === hand.ownerSeat &&
    (hand.ownerSeat === view.viewerSeat) === (hand.availableCardIds !== undefined),
  ) && view.dayState.placedCards.every((placedCard) => {
    const canSee = placedCard.faceUp || view.dayState.deckOwnership[placedCard.ownerDeckId] === view.viewerSeat;
    return canSee === (placedCard.cardId !== undefined) && canSee === (placedCard.cardKind !== undefined);
  }) && (view.viewerSeat !== 'spectator' || view.legalActions.length === 0);
}
