import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RoomStateMessage, SharedNotes } from '@tragedy-looper/protocol';
import type { PlotId, ViewerSeatId } from '@tragedy-looper/shared';
import { EMPTY_NOTES, loadDraft, mergeNotes, notesEqual, saveDraft, togglePlot } from '../../lib/notes';
import { browserStorage } from '../../lib/session-store';
import type { GameClient } from '../../net/game-client';

/**
 * 推理笔记控制器：提升到牌桌层级，让抽屉笔记矩阵与规则表的「排除」开关共用同一份状态，
 * 切换页签也不会丢失未发送的修改。
 */
export interface NotesController {
  /** 仅主角席位可记笔记 */
  readonly enabled: boolean;
  readonly allowed: boolean;
  readonly mode: 'shared' | 'draft';
  readonly setMode: (mode: 'shared' | 'draft') => void;
  readonly editable: boolean;
  /** 当前视图（共享或草稿）的笔记 */
  readonly notes: SharedNotes;
  readonly change: (next: SharedNotes) => void;
  readonly togglePlot: (kind: 'main' | 'sub', id: PlotId) => void;
  readonly mergeDraft: () => void;
}

export function useNotesController(args: {
  readonly client: GameClient;
  readonly room: RoomStateMessage;
  readonly seat: ViewerSeatId;
  readonly sharedNotes: SharedNotes | undefined;
}): NotesController {
  const { client, room, seat, sharedNotes } = args;
  const enabled = seat !== 'mastermind' && seat !== 'spectator';
  const allowed = room.tableTalkAllowed;
  const storage = useMemo(() => browserStorage(), []);
  const [mode, setMode] = useState<'shared' | 'draft'>(allowed ? 'shared' : 'draft');
  const [draft, setDraft] = useState<SharedNotes>(() => loadDraft(storage, room.roomId, seat));
  const [shared, setShared] = useState<SharedNotes>(sharedNotes ?? EMPTY_NOTES);
  const pendingSend = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastSent = useRef<SharedNotes | undefined>(undefined);

  // 表台交流开关切换时自动切换默认视图
  useEffect(() => setMode(allowed ? 'shared' : 'draft'), [allowed]);

  // 接收队友更新：本地无待发送修改时直接采用服务端版本
  useEffect(() => {
    if (!sharedNotes || pendingSend.current) return;
    setShared(sharedNotes);
  }, [sharedNotes]);

  useEffect(() => () => clearTimeout(pendingSend.current), []);

  const updateShared = useCallback((next: SharedNotes) => {
    if (!allowed) return;
    setShared(next);
    clearTimeout(pendingSend.current);
    pendingSend.current = setTimeout(() => {
      pendingSend.current = undefined;
      if (lastSent.current && notesEqual(lastSent.current, next)) return;
      lastSent.current = next;
      client.updateSharedNotes(next);
    }, 450);
  }, [allowed, client]);

  const updateDraft = useCallback((next: SharedNotes) => {
    setDraft(next);
    saveDraft(storage, room.roomId, seat, next);
  }, [room.roomId, seat, storage]);

  const editable = enabled && (mode === 'draft' || allowed);
  const notes = mode === 'shared' ? shared : draft;
  const change = mode === 'shared' ? updateShared : updateDraft;

  return {
    enabled,
    allowed,
    mode,
    setMode,
    editable,
    notes,
    change: (next) => {
      if (editable) change(next);
    },
    togglePlot: (kind, id) => {
      if (editable) change(togglePlot(notes, kind, id));
    },
    mergeDraft: () => updateShared(mergeNotes(shared, draft)),
  };
}
