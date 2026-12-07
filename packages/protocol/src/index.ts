import type { GameMode, PlayerCount, TableTalkMode, ViewerSeatId } from '@tragedy-looper/shared';

/** 联机协议语义版本（与宿主平台解耦，供 Node WS 与未来 Cloudflare DO 复用） */
export const PROTOCOL_VERSION = '0.1.0';

/** 客户端上行指令信封 */
export type ClientMessage =
  | {
      readonly type: 'ping';
      readonly clientTimeMs: number;
    }
  | {
      readonly type: 'join_room';
      readonly roomId: string;
      readonly displayName: string;
      readonly preferredSeat?: ViewerSeatId;
    }
  | {
      readonly type: 'create_room';
      readonly mode: GameMode;
      readonly playerCount: PlayerCount;
      readonly tableTalk: TableTalkMode;
      readonly scriptId: string;
    }
  | {
      readonly type: 'dispatch_action';
      readonly roomId: string;
      readonly actionType: string;
      readonly payload?: Record<string, unknown>;
    };

/** 服务端下行事件信封（视角裁剪后的视图必须作为 view 字段下发） */
export type ServerMessage<TView = unknown> =
  | {
      readonly type: 'pong';
      readonly protocolVersion: string;
      readonly serverTimeMs: number;
    }
  | {
      readonly type: 'room_view';
      readonly protocolVersion: string;
      readonly roomId: string;
      readonly viewerSeat: ViewerSeatId;
      readonly revision: number;
      readonly view: TView;
    }
  | {
      readonly type: 'error';
      readonly code: string;
      readonly message: string;
    };

/** 运行时解析客户端 JSON 消息（无外部框架依赖） */
export function parseClientMessage(raw: string): ClientMessage | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || !('type' in parsed)) {
      return null;
    }
    const candidate = parsed as Record<string, unknown>;
    switch (candidate.type) {
      case 'ping':
        return typeof candidate.clientTimeMs === 'number'
          ? { type: 'ping', clientTimeMs: candidate.clientTimeMs }
          : null;
      case 'join_room':
        if (typeof candidate.roomId === 'string' && typeof candidate.displayName === 'string') {
          return {
            type: 'join_room',
            roomId: candidate.roomId,
            displayName: candidate.displayName,
          };
        }
        return null;
      case 'create_room':
        if (
          (candidate.mode === 'auto' || candidate.mode === 'manual') &&
          (candidate.playerCount === 2 || candidate.playerCount === 3 || candidate.playerCount === 4) &&
          (candidate.tableTalk === 'open' || candidate.tableTalk === 'time_spiral_only') &&
          typeof candidate.scriptId === 'string'
        ) {
          return {
            type: 'create_room',
            mode: candidate.mode,
            playerCount: candidate.playerCount,
            tableTalk: candidate.tableTalk,
            scriptId: candidate.scriptId,
          };
        }
        return null;
      case 'dispatch_action':
        if (typeof candidate.roomId === 'string' && typeof candidate.actionType === 'string') {
          return {
            type: 'dispatch_action',
            roomId: candidate.roomId,
            actionType: candidate.actionType,
            ...(typeof candidate.payload === 'object' && candidate.payload !== null
              ? { payload: candidate.payload as Record<string, unknown> }
              : {}),
          };
        }
        return null;
      default:
        return null;
    }
  } catch {
    return null;
  }
}

/** 序列化服务端下行消息 */
export function serializeServerMessage<TView>(message: ServerMessage<TView>): string {
  return JSON.stringify(message);
}
