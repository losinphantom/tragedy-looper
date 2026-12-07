import { createContext, useContext } from 'react';
import type { RoomStateMessage, SharedNotes } from '@tragedy-looper/protocol';
import type { ActionCardId, CharacterId, DeckId, LocationId } from '@tragedy-looper/shared';
import type { GameClient, SessionInfo } from '../../net/game-client';
import type { ActionDraft, CardTarget, MatchView, Snapshot } from '../../lib/types';

export interface SelectedCard {
  readonly deckId: DeckId;
  readonly cardId: ActionCardId;
}

/** 某个决策面板正在请求玩家在棋盘上点选目标 */
export interface TargetPicker {
  readonly label: string;
  readonly targets: readonly CardTarget[];
  readonly onPick: (target: CardTarget) => void;
}

export interface PopoverState {
  readonly target: CardTarget;
  readonly x: number;
  readonly y: number;
}

export interface TableCtx {
  readonly client: GameClient;
  readonly view: MatchView;
  readonly snapshot: Snapshot;
  readonly room: RoomStateMessage;
  readonly session: SessionInfo;
  readonly sharedNotes: SharedNotes | undefined;
  readonly isMastermind: boolean;
  /** 剧作家人工桌或 GM Override 开启：允许拖拽/微调 */
  readonly canAdjust: boolean;
  readonly selected: SelectedCard | undefined;
  readonly setSelected: (card: SelectedCard | undefined) => void;
  readonly hoverCharacter: CharacterId | undefined;
  readonly setHoverCharacter: (id: CharacterId | undefined) => void;
  readonly picker: TargetPicker | undefined;
  readonly setPicker: (picker: TargetPicker | undefined) => void;
  readonly popover: PopoverState | undefined;
  readonly setPopover: (popover: PopoverState | undefined) => void;
  readonly zoomCard: ActionCardId | undefined;
  readonly setZoomCard: (id: ActionCardId | undefined) => void;
  readonly dispatch: (draft: ActionDraft) => void;
  /** 选中手牌后点击棋盘目标 */
  readonly placeOn: (target: CardTarget) => void;
  readonly moveCharacter: (characterId: CharacterId, locationId: LocationId) => void;
}

export const TableContext = createContext<TableCtx | null>(null);

export function useTable(): TableCtx {
  const ctx = useContext(TableContext);
  if (!ctx) throw new Error('缺少牌桌上下文');
  return ctx;
}
