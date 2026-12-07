import type { EngineAction, ProjectedMatchView } from '@tragedy-looper/engine';
import type {
  CharacterId, GameMode, PlayerCount, PlotId, RoleId, ScriptId, TableTalkMode,
  TragedySetId, ViewerSeatId,
} from '@tragedy-looper/shared';

export { parseClientMessage, parseServerMessage, serializeClientMessage, serializeServerMessage } from './messages.js';
export type { EngineAction, ProjectedMatchView } from '@tragedy-looper/engine';
export { PROTOCOL_VERSION, ERROR_CODES } from './constants.js';
import type { ERROR_CODES } from './constants.js';

export interface RoomOptions {
  readonly mode: GameMode;
  readonly playerCount: PlayerCount;
  readonly tableTalk: TableTalkMode;
  readonly scriptId: ScriptId;
  readonly loopCountOverride?: number;
  readonly strictMastermindConfirm?: boolean;
}

export interface RoomConfig extends RoomOptions {
  readonly strictMastermindConfirm: boolean;
}

export interface PublicScriptInfo {
  readonly id: ScriptId;
  readonly number: number;
  readonly titleZh: string;
  readonly titleEn: string;
  readonly tragedySetId: TragedySetId;
  readonly defaultLoops: number;
  readonly daysPerLoop: number;
  readonly recommendedLoops: readonly {
    readonly loops: number;
    readonly difficulty: number;
    readonly labelZh: string;
  }[];
  readonly publicRuleHints: readonly string[];
}

export interface PublicRoomSummary {
  readonly roomId: string;
  readonly hostDisplayName: string;
  readonly mode: GameMode;
  readonly playerCount: PlayerCount;
  readonly seatedCount: number;
  readonly scriptId: ScriptId;
  readonly scriptTitleZh: string;
  readonly status: 'lobby' | 'playing' | 'finished';
}

export interface RoomMember {
  readonly memberId: string;
  readonly displayName: string;
  readonly seat: ViewerSeatId;
  readonly isHost: boolean;
  readonly online: boolean;
  readonly ready: boolean;
}

export type RoleMark = 'excluded' | 'suspected' | 'confirmed';

/** 整份共享笔记替换，缺省的矩阵项表示未标记。 */
export interface SharedNotes {
  readonly roleMarks: Readonly<Partial<Record<CharacterId, Readonly<Partial<Record<RoleId, RoleMark>>>>>>;
  readonly excludedMainPlotIds: readonly PlotId[];
  readonly excludedSubplotIds: readonly PlotId[];
  readonly text: string;
}

export type ClientMessage =
  | { readonly type: 'ping'; readonly clientTimeMs: number }
  | ({ readonly type: 'create_room'; readonly displayName: string } & RoomOptions)
  | {
      readonly type: 'join_room';
      readonly roomId: string;
      readonly displayName: string;
      readonly preferredSeat?: ViewerSeatId;
      readonly reconnectToken?: string;
    }
  | { readonly type: 'switch_seat'; readonly seat: ViewerSeatId }
  | { readonly type: 'set_ready'; readonly ready: boolean }
  | { readonly type: 'start_match' }
  | { readonly type: 'dispatch_action'; readonly action: EngineAction; readonly expectedRevision?: number }
  | { readonly type: 'update_shared_notes'; readonly notes: SharedNotes }
  | { readonly type: 'request_snapshot' }
  | { readonly type: 'leave_room' };

export type ErrorCode = (typeof ERROR_CODES)[number];
export type RoomStateMessage = Extract<ServerMessage, { type: 'room_state' }>;
export type MatchSnapshotMessage = Extract<ServerMessage, { type: 'match_snapshot' }>;

export type ServerMessage =
  | { readonly type: 'pong'; readonly protocolVersion: string; readonly serverTimeMs: number }
  | {
      readonly type: 'session_welcome';
      readonly protocolVersion: string;
      readonly roomId: string;
      readonly memberId: string;
      readonly reconnectToken: string;
      readonly seat: ViewerSeatId;
      readonly isHost: boolean;
    }
  | {
      readonly type: 'room_state';
      readonly roomId: string;
      readonly config: RoomConfig;
      readonly members: readonly RoomMember[];
      readonly started: boolean;
      readonly tableTalkAllowed: boolean;
    }
  | {
      readonly type: 'match_snapshot';
      readonly protocolVersion: string;
      readonly roomId: string;
      readonly viewerSeat: ViewerSeatId;
      readonly revision: number;
      readonly view: ProjectedMatchView;
      readonly legalActions: readonly EngineAction['type'][];
      readonly sharedNotes?: SharedNotes;
    }
  | { readonly type: 'shared_notes_updated'; readonly roomId: string; readonly sharedNotes: SharedNotes }
  | { readonly type: 'error'; readonly code: ErrorCode; readonly message: string };
