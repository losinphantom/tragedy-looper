import type { ActionCardTarget, EngineAction, GoodwillAbilityRequest } from '@tragedy-looper/engine';
import {
  DAY_PHASES, DECK_IDS, INCIDENT_OUTCOMES, LOSS_KINDS, PLAYER_SEAT_IDS, PROTAGONIST_DECK_IDS,
  PROTAGONIST_SEAT_IDS, TOKEN_KINDS, isActionCardId, isCharacterId, isLocationId, isPlotId, isRoleId,
} from '@tragedy-looper/shared';
import {
  boolean, id, integer, oneOf, optional, positive, record, shape, text, union, variants,
} from './validation.js';

export const playerSeat = oneOf(PLAYER_SEAT_IDS);
export const protagonistSeat = oneOf(PROTAGONIST_SEAT_IDS);
export const deck = oneOf(DECK_IDS);
export const protagonistDeck = oneOf(PROTAGONIST_DECK_IDS);
export const phase = oneOf(DAY_PHASES);
export const incidentOutcome = oneOf(INCIDENT_OUTCOMES);
export const loopOutcome = oneOf(['protagonists_win', ...LOSS_KINDS]);
export const visibility = oneOf(['public', 'mastermind_only']);
export const dayEndKind = oneOf([
  'killer_kill_key_person', 'killer_kill_protagonists', 'loved_one_kill_protagonists',
  'time_traveler_low_goodwill_loss',
]);
export const target = union(
  shape<Extract<ActionCardTarget, { kind: 'character' }>>({
    kind: oneOf(['character']), characterId: isCharacterId,
  }),
  shape<Extract<ActionCardTarget, { kind: 'location' }>>({
    kind: oneOf(['location']), locationId: isLocationId,
  }),
);

const signedUnit = oneOf([-1, 1]);
const goodwillFields = {
  characterId: isCharacterId, abilityId: id, targetCharacterId: optional(isCharacterId),
  targetLocationId: optional(isLocationId), paranoiaDelta: optional(signedUnit),
  recoverCardId: optional(isActionCardId), incidentDay: optional(positive), namedSubplotId: optional(isPlotId),
};
export const goodwillRequest = shape<GoodwillAbilityRequest>(goodwillFields);

const actor = { actorSeat: playerSeat };
const character = { ...actor, characterId: isCharacterId };
const move = { ...character, locationId: isLocationId };
const alive = { ...character, alive: boolean };
const markers = {
  ...character, extraGuardMarker: optional(boolean), forbiddenLocationsRevoked: optional(boolean),
  incidentSuppressedThisLoop: optional(boolean),
};
const token = { ...actor, target, tokenType: oneOf(TOKEN_KINDS), delta: integer(-1000, 1000) };
const announcement = { ...actor, visibility, message: text(1, 2000) };
const reason = optional(text(0, 500));
const roleReveal = shape({ characterId: isCharacterId, roleId: isRoleId });
const culpritReveal = shape({ day: positive, culpritId: isCharacterId });

const actionFields = {
  toggle_gm_override: { ...actor, enabled: boolean },
  undo: actor,
  advance_phase_placeholder: actor,
  choose_henchman_location: { ...actor, locationId: isLocationId },
  place_card: { ...actor, deckId: deck, cardId: isActionCardId, target },
  unplace_card: { ...actor, slotId: id },
  resolve_cultist_forbid_intrigue: { ...actor, ignore: boolean },
  use_mastermind_ability: {
    ...actor,
    abilityKind: oneOf(['brain', 'conspiracy_theorist', 'factor_conspiracy_theorist', 'an_unsettling_rumor', 'doctor_bidirectional']),
    sourceCharacterId: optional(isCharacterId), target, paranoiaDelta: optional(signedUnit),
  },
  end_mastermind_abilities: actor,
  request_goodwill_ability: { ...actor, ...goodwillFields },
  respond_goodwill_refusal: { ...actor, accept: boolean },
  informer_select_subplot: { ...actor, revealedSubplotId: isPlotId },
  end_goodwill_abilities: actor,
  resolve_incident_choice: {
    ...actor, targetCharacterId: optional(isCharacterId), secondaryCharacterId: optional(isCharacterId),
    targetLocationId: optional(isLocationId), tokenType: optional(oneOf(TOKEN_KINDS)),
  },
  transfer_deck_to_next_leader: { ...actor, deckId: protagonistDeck },
  choose_serial_killer_order: character,
  resolve_day_end_ability: {
    ...actor, choice: union(oneOf(['skip']), shape({ kind: dayEndKind, sourceCharacterId: isCharacterId })),
  },
  start_next_loop: { ...actor, henchmanLocation: optional(isLocationId) },
  enter_final_guess: actor,
  submit_final_guess_character: { ...character, roleId: isRoleId },
  submit_final_guess: { ...actor, guesses: record(isCharacterId, isRoleId) },
  manual_reveal_cards: actor,
  manual_clear_cards: { ...actor, exhaustOncePerLoop: optional(boolean) },
  manual_move_character: move,
  manual_adjust_token: token,
  manual_set_character_alive: alive,
  manual_set_character_marker: markers,
  manual_set_phase: {
    ...actor, phase, day: optional(positive), leaderSeat: optional(protagonistSeat),
    transferDeckId: optional(protagonistDeck),
  },
  manual_set_incident_outcome: { ...actor, day: positive, outcome: incidentOutcome },
  manual_reveal_info: {
    ...actor, revealRole: optional(roleReveal), revealSubplotId: optional(isPlotId),
    revealIncidentCulprit: optional(culpritReveal),
  },
  manual_end_loop: { ...actor, outcome: loopOutcome, henchmanLocation: optional(isLocationId) },
  manual_log: announcement,
  gm_override_move_character: { ...move, reason },
  gm_override_adjust_token: { ...token, reason },
  gm_override_set_character_alive: { ...alive, reason },
  gm_override_set_marker: { ...markers, reason },
  gm_override_announce: announcement,
};

export const engineAction = variants<EngineAction>(actionFields);
export const actionType = oneOf(Object.keys(actionFields));
