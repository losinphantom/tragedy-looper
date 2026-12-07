import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CharacterId, LocationId } from '@tragedy-looper/shared';
import { useClient, useClientState } from '../../net/use-client';
import { checkCardTarget, placeableDecks } from '../../lib/table-derive';
import type { ActionDraft, CardTarget } from '../../lib/types';
import { AdjustPopover } from './AdjustPopover';
import { Board } from './Board';
import { CardZoom } from './CardZoom';
import { DataBar } from './DataBar';
import { HandBar } from './HandBar';
import { StatusOverlays } from './StatusOverlays';
import { Drawer } from '../drawer/Drawer';
import { RuleSheetOverlay } from '../rules/RuleSheet';
import {
  TableContext, type PopoverState, type RuleSheetState, type SelectedCard, type TableCtx, type TargetPicker,
} from './table-context';
import { useNotesController } from './use-notes';

/** 输入控件内按键不触发全局快捷键 */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

export function Table() {
  const client = useClient();
  const state = useClientState();
  const snapshot = state.snapshot!;
  const room = state.room!;
  const session = state.session!;
  const view = snapshot.view;
  const isMastermind = view.viewerSeat === 'mastermind';
  const canAdjust = isMastermind && (view.mode === 'manual' || view.gmOverrideEnabled);

  const [selected, setSelected] = useState<SelectedCard>();
  const [hoverCharacter, setHoverCharacter] = useState<CharacterId>();
  const [picker, setPicker] = useState<TargetPicker>();
  const [popover, setPopover] = useState<PopoverState>();
  const [zoomCard, setZoomCard] = useState<SelectedCard['cardId']>();
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [ruleSheet, setRuleSheet] = useState<RuleSheetState>();
  const notes = useNotesController({ client, room, seat: view.viewerSeat, sharedNotes: state.sharedNotes });
  const openRuleSheet = useCallback((next?: RuleSheetState) => setRuleSheet(next ?? { section: 'all' }), []);
  const closeRuleSheet = useCallback(() => setRuleSheet(undefined), []);

  // 快照更新后校正失效的选中牌与悬浮条
  useEffect(() => {
    setSelected((current) => {
      if (!current) return current;
      const stillOk = placeableDecks(view).includes(current.deckId) &&
        (view.hands[current.deckId].availableCardIds ?? []).includes(current.cardId);
      return stillOk ? current : undefined;
    });
    if (!canAdjust) setPopover(undefined);
  }, [snapshot.revision, view, canAdjust]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.key === 'r' || event.key === 'R') && !event.ctrlKey && !event.metaKey && !event.altKey && !isTypingTarget(event.target)) {
        event.preventDefault();
        setRuleSheet((current) => (current ? undefined : { section: 'all' }));
        return;
      }
      if (event.key !== 'Escape') return;
      setRuleSheet(undefined);
      setSelected(undefined);
      setPicker(undefined);
      setPopover(undefined);
      setZoomCard(undefined);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const dispatch = useCallback((draft: ActionDraft) => {
    if (!client.dispatch(draft)) client.toast('连接尚未就绪，操作未发送', 'warn');
  }, [client]);

  const placeOn = useCallback((target: CardTarget) => {
    if (!selected) return;
    const check = checkCardTarget(view, selected.deckId, selected.cardId, target);
    if (!check.legal) {
      client.toast(check.reason ?? '该目标不可放置', 'warn');
      return;
    }
    if (check.bluff) client.toast('该牌放在地点上无效果，仅作虚张声势', 'info');
    dispatch({ type: 'place_card', deckId: selected.deckId, cardId: selected.cardId, target });
    setSelected(undefined);
  }, [client, dispatch, selected, view]);

  const moveCharacter = useCallback((characterId: CharacterId, locationId: LocationId) => {
    if (!canAdjust) return;
    const current = view.dayState.characters[characterId]?.location;
    if (current === locationId) return;
    dispatch(view.mode === 'manual'
      ? { type: 'manual_move_character', characterId, locationId }
      : { type: 'gm_override_move_character', characterId, locationId, reason: 'GM 拖拽修正角色位置' });
  }, [canAdjust, dispatch, view]);

  const ctx = useMemo<TableCtx>(() => ({
    client, view, snapshot, room, session, sharedNotes: state.sharedNotes, isMastermind, canAdjust,
    selected, setSelected, hoverCharacter, setHoverCharacter, picker, setPicker, popover, setPopover,
    zoomCard, setZoomCard, dispatch, placeOn, moveCharacter, notes, ruleSheet, openRuleSheet, closeRuleSheet,
  }), [client, view, snapshot, room, session, state.sharedNotes, isMastermind, canAdjust, selected,
    hoverCharacter, picker, popover, zoomCard, dispatch, placeOn, moveCharacter, notes, ruleSheet, openRuleSheet, closeRuleSheet]);

  const tone = isMastermind ? 'mastermind' : view.viewerSeat === 'spectator' ? 'spectator' : 'protagonist';

  return (
    <TableContext.Provider value={ctx}>
      <div className={`tl-table seat-${tone} ${drawerOpen ? '' : 'is-drawer-collapsed'} ${view.gmOverrideEnabled ? 'is-gm' : ''}`}>
        <DataBar />
        <Board />
        <HandBar />
        <Drawer open={drawerOpen} onToggle={() => setDrawerOpen((open) => !open)} />
        <AdjustPopover />
        <CardZoom />
        <StatusOverlays />
        {ruleSheet && <RuleSheetOverlay />}
      </div>
    </TableContext.Provider>
  );
}
