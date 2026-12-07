import {
  CHARACTER_IDS, PLOT_IDS, PROTAGONIST_SEAT_IDS, ROLE_IDS,
  isPlotId, isScriptId,
} from '@tragedy-looper/shared';
import { actionType, engineAction } from './actions.js';
import { ERROR_CODES, PROTOCOL_VERSION } from './constants.js';
import type { ClientMessage, RoomConfig, RoomMember, RoomOptions, ServerMessage, SharedNotes } from './index.js';
import { mode, playerCount, projectedView, tableTalk, viewerSeat } from './match-view.js';
import { array, boolean, id, natural, oneOf, optional, positive, record, shape, text, variants } from './validation.js';

const version = oneOf([PROTOCOL_VERSION]);
const displayName = (value: unknown) => typeof value === 'string' && value.trim().length > 0 &&
  value.length <= 40 && !/[\u0000-\u001f\u007f]/u.test(value);
const token = (value: unknown) => typeof value === 'string' && /^[A-Za-z0-9_-]{32,128}$/.test(value);
const roomId = (value: unknown) => typeof value === 'string' && /^[A-Z0-9]{6}$/.test(value);
const roomOptions = {
  mode, playerCount, tableTalk, scriptId: isScriptId, loopCountOverride: optional(positive),
} satisfies Record<Exclude<keyof RoomOptions, 'strictMastermindConfirm'>, (value: unknown) => boolean>;
const roomConfig = shape<RoomConfig>({ ...roomOptions, strictMastermindConfirm: boolean });
const roomMember = shape<RoomMember>({
  memberId: id, displayName, seat: viewerSeat, isHost: boolean, online: boolean, ready: boolean,
});
const plotList = array(isPlotId, PLOT_IDS.length);
const sharedNotes = shape<SharedNotes>({
  roleMarks: record(
    oneOf(CHARACTER_IDS),
    record(oneOf(ROLE_IDS), oneOf(['excluded', 'suspected', 'confirmed'])),
  ),
  excludedMainPlotIds: plotList, excludedSubplotIds: plotList, text: text(0, 4000),
});

const client = variants<ClientMessage>({
  ping: { clientTimeMs: natural },
  create_room: { ...roomOptions, displayName, strictMastermindConfirm: optional(boolean) },
  join_room: { roomId, displayName, preferredSeat: optional(viewerSeat), reconnectToken: optional(token) },
  switch_seat: { seat: viewerSeat },
  set_ready: { ready: boolean },
  start_match: {},
  dispatch_action: { action: engineAction, expectedRevision: optional(natural) },
  update_shared_notes: { notes: sharedNotes },
  request_snapshot: {},
  leave_room: {},
});
const server = variants<ServerMessage>({
  pong: { protocolVersion: version, serverTimeMs: natural },
  session_welcome: { protocolVersion: version, roomId, memberId: id, reconnectToken: token, seat: viewerSeat, isHost: boolean },
  room_state: { roomId, config: roomConfig, members: array(roomMember), started: boolean, tableTalkAllowed: boolean },
  match_snapshot: {
    protocolVersion: version, roomId, viewerSeat, revision: natural, view: projectedView,
    legalActions: array(actionType), sharedNotes: optional(sharedNotes),
  },
  shared_notes_updated: { roomId, sharedNotes },
  error: { code: oneOf(ERROR_CODES), message: text(1, 500) },
});

function parse(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

export function parseClientMessage(raw: string): ClientMessage | null {
  const value = parse(raw);
  if (!client(value)) return null;
  return value.type === 'create_room'
    ? { ...value, strictMastermindConfirm: value.strictMastermindConfirm ?? true }
    : value;
}

export function parseServerMessage(raw: string): ServerMessage | null {
  const value = parse(raw);
  if (!server(value)) return null;
  if (value.type === 'match_snapshot') {
    const { roomId, viewerSeat, view, legalActions, sharedNotes } = value;
    const hero = PROTAGONIST_SEAT_IDS.some((seat) => seat === viewerSeat);
    if (view.matchId !== roomId || view.viewerSeat !== viewerSeat ||
      legalActions.length !== view.legalActions.length ||
      legalActions.some((action, index) => action !== view.legalActions[index]) ||
      (!hero && sharedNotes !== undefined)) return null;
  }
  return value;
}

export function serializeClientMessage(message: ClientMessage): string {
  return JSON.stringify(message);
}

export function serializeServerMessage(message: ServerMessage): string {
  return JSON.stringify(message);
}
