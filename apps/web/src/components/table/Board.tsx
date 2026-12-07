import {
  createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState,
  type MouseEvent as ReactMouseEvent, type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { LOCATIONS, type CharacterId, type LocationId, type RoleId } from '@tragedy-looper/shared';
import {
  boardImage, cardBackImage, cardDef, cardImage, characterDef, characterImage, characterName, roleName,
} from '../../lib/catalog';
import { DECK_META, LOCATION_NAMES, PHASE_LABELS, ROLE_SHORT } from '../../lib/labels';
import { isMoveKind, previewMove, type MovePreview } from '../../lib/move-preview';
import {
  cardsOnTarget, charactersAt, checkCardTarget, effectiveForbidden, isPanicked, knownKindsOn,
  offBoardCharacters, phaseIndex, targetKey,
} from '../../lib/table-derive';
import type { CardTarget, CharacterState, PlacedCard, ResolvedCard } from '../../lib/types';
import { useTable } from './table-context';

// ---------------------------------------------------------------------------
// 棋盘元素引用注册（用于计算移动预览箭头坐标）
// ---------------------------------------------------------------------------
type RefRegistry = Map<string, HTMLElement>;
const RefContext = createContext<RefRegistry>(new Map());

function useRegister(key: string) {
  const registry = useContext(RefContext);
  return useCallback((el: HTMLElement | null) => {
    if (el) registry.set(key, el);
    else registry.delete(key);
  }, [registry, key]);
}

interface DragState {
  readonly characterId: CharacterId;
}

const DragContext = createContext<{
  drag: DragState | undefined;
  setDrag: (drag: DragState | undefined) => void;
  movePreview: MovePreview | undefined;
}>({ drag: undefined, setDrag: () => undefined, movePreview: undefined });

export function Board() {
  const { view, selected, hoverCharacter, picker, setPicker } = useTable();
  const registry = useMemo<RefRegistry>(() => new Map(), []);
  const boardRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState>();

  // 计算当前需要预览的移动：选中移动牌悬停角色，或悬停一个身上已有已知移动牌的角色
  const movePreview = useMemo(() => {
    if (!hoverCharacter) return undefined;
    const state = view.dayState.characters[hoverCharacter];
    if (!state || !state.onBoard || !state.alive) return undefined;
    const known = knownKindsOn(view, hoverCharacter);
    const selectedKind = selected ? cardDef(selected.cardId).kind : undefined;
    const primary = selectedKind && isMoveKind(selectedKind) ? selectedKind : known.find(isMoveKind);
    if (!primary) return undefined;
    const rest = selectedKind && isMoveKind(selectedKind) ? known : known.filter((kind, i) => i !== known.indexOf(primary));
    return previewMove({
      from: state.location,
      cardKind: primary,
      knownKinds: rest,
      forbiddenLocations: characterDef(hoverCharacter)?.forbiddenLocations ?? [],
      forbiddenRevoked: state.forbiddenLocationsRevoked,
    });
  }, [hoverCharacter, selected, view]);

  const dragValue = useMemo(() => ({ drag, setDrag, movePreview }), [drag, movePreview]);
  const offBoard = offBoardCharacters(view);

  return (
    <RefContext.Provider value={registry}>
      <DragContext.Provider value={dragValue}>
        <main className="tl-board-wrap">
          <div className={`tl-board ${selected ? 'is-targeting' : ''} ${picker ? 'is-picking' : ''}`} ref={boardRef}>
            {LOCATIONS.map((loc) => <LocationCell key={loc.id} locationId={loc.id} col={loc.coord.col} row={loc.coord.row} />)}
            <div className="tl-board-cross" aria-hidden>
              <span className="tl-cross-h" />
              <span className="tl-cross-v" />
              <span className="tl-cross-medal">
                <b>{view.dayState.currentDay}</b>
                <small>DAY</small>
              </span>
            </div>
            <MoveArrow boardRef={boardRef} registry={registry} preview={movePreview} characterId={hoverCharacter} />
            <PhaseBanner />
            {offBoard.length > 0 && (
              <div className="tl-offboard">
                <span>未入场</span>
                {offBoard.map((id) => (
                  <span key={id} className="tl-offboard-chip" title={`第 ${view.publicScript.entersOnLoopByCharacter[id] ?? '?'} 轮回起入场`}>
                    <img src={characterImage(id)} alt="" />
                    {characterName(id)}
                    <small>L{view.publicScript.entersOnLoopByCharacter[id] ?? '?'}</small>
                  </span>
                ))}
              </div>
            )}
            {picker && (
              <div className="tl-picker-banner">
                <span>{picker.label}</span>
                <button type="button" className="tl-btn tl-btn-small tl-btn-ghost" onClick={() => setPicker(undefined)}>取消</button>
              </div>
            )}
          </div>
        </main>
      </DragContext.Provider>
    </RefContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// 阶段切换横幅（短暂浮现于棋盘中央）
// ---------------------------------------------------------------------------
function PhaseBanner() {
  const { view } = useTable();
  const key = `${view.loopState.currentLoop}-${view.dayState.currentDay}-${view.dayState.phase}-${view.loopState.status}`;
  const [shown, setShown] = useState<string>();
  useEffect(() => {
    setShown(key);
    const timer = setTimeout(() => setShown(undefined), 1800);
    return () => clearTimeout(timer);
  }, [key]);
  if (shown !== key || view.loopState.status !== 'playing') return null;
  return (
    <div className="tl-phase-banner" key={key}>
      <small>LOOP {view.loopState.currentLoop} · DAY {view.dayState.currentDay}</small>
      <strong>{PHASE_LABELS[view.dayState.phase].full}</strong>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 地点格
// ---------------------------------------------------------------------------
function LocationCell({ locationId, col, row }: { readonly locationId: LocationId; readonly col: number; readonly row: number }) {
  const { view, selected, placeOn, picker, canAdjust, setPopover, moveCharacter } = useTable();
  const { drag, setDrag, movePreview } = useContext(DragContext);
  const register = useRegister(`l:${locationId}`);
  const target: CardTarget = { kind: 'location', locationId };
  const chars = charactersAt(view, locationId);
  const intrigue = view.dayState.locationIntrigue[locationId];
  const isTurf = view.publicScript.bossTurf === locationId;

  let targetClass = '';
  if (selected) {
    const check = checkCardTarget(view, selected.deckId, selected.cardId, target);
    targetClass = !check.legal ? 'is-target-bad' : check.bluff ? 'is-target-bluff' : 'is-target-ok';
  }
  const pickable = picker?.targets.some((t) => targetKey(t) === targetKey(target)) ?? false;
  const dragForbidden = drag ? effectiveForbidden(drag.characterId, view.dayState.characters[drag.characterId]).includes(locationId) : false;
  const moveClass = movePreview && movePreview.target === locationId && movePreview.target !== movePreview.from
    ? (movePreview.blockedByForbidden || movePreview.cancelledByForbid ? 'is-move-blocked' : 'is-move-target')
    : '';

  const onClick = () => {
    if (picker) {
      if (pickable) picker.onPick(target);
      return;
    }
    if (selected) placeOn(target);
  };

  const openPopover = (event: ReactMouseEvent) => {
    if (!canAdjust) return;
    event.preventDefault();
    event.stopPropagation();
    setPopover({ target, x: event.clientX, y: event.clientY });
  };

  const density = chars.length <= 3 ? 'd-lg' : chars.length <= 5 ? 'd-md' : chars.length <= 8 ? 'd-sm' : 'd-xs';

  return (
    <section
      ref={register}
      data-location={locationId}
      className={`tl-loc loc-${locationId} ${targetClass} ${pickable ? 'is-pickable' : ''} ${moveClass} ${drag ? (dragForbidden ? 'is-drop-bad' : 'is-drop-ok') : ''}`}
      style={{ gridColumn: col + 1, gridRow: row + 1 }}
      onClick={onClick}
      onContextMenu={openPopover}
      onDragOver={(event) => {
        if (!drag && !(selected && event.dataTransfer.types.includes('text/tl-card'))) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
      }}
      onDrop={(event) => {
        event.preventDefault();
        if (event.dataTransfer.types.includes('text/tl-card')) {
          placeOn(target);
          return;
        }
        const id = (drag?.characterId ?? event.dataTransfer.getData('text/plain')) as CharacterId;
        setDrag(undefined);
        if (id) moveCharacter(id, locationId);
      }}
      aria-label={`${LOCATION_NAMES[locationId]}，阴谋 ${intrigue}`}
    >
      <img className="tl-loc-bg" src={boardImage(locationId)} alt="" draggable={false} />
      <header className="tl-loc-head">
        <div className="tl-loc-title">
          <strong>{LOCATION_NAMES[locationId]}</strong>
          <span>{LOCATIONS.find((loc) => loc.id === locationId)?.nameEn}</span>
          {isTurf && <span className="tl-turf-tag" title="大人物的领地">领地</span>}
        </div>
        <SlotStack target={target} />
        <button
          type="button"
          className={`tl-intrigue-badge ${intrigue > 0 ? 'has-value' : ''} ${canAdjust ? 'is-adjustable' : ''}`}
          title={canAdjust ? '点击微调地点阴谋' : '地点阴谋'}
          onClick={(event) => {
            if (canAdjust && !selected && !picker) openPopover(event);
          }}
        >
          <i>◆</i>{intrigue}
        </button>
      </header>
      <div className={`tl-loc-chars ${density}`}>
        {chars.map((state) => <CharacterTile key={state.characterId} state={state} />)}
      </div>
      {moveClass && (
        <div className="tl-move-stamp">{moveClass === 'is-move-blocked' ? (movePreview?.cancelledByForbid ? '移动禁止 · 原地不动' : '禁入区 · 移动取消') : '预计落点'}</div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// 人物卡
// ---------------------------------------------------------------------------
function CharacterTile({ state }: { readonly state: CharacterState }) {
  const {
    view, selected, placeOn, picker, canAdjust, setPopover, setHoverCharacter, isMastermind,
  } = useTable();
  const { setDrag } = useContext(DragContext);
  const id = state.characterId;
  const def = characterDef(id);
  const register = useRegister(`c:${id}`);
  const target: CardTarget = { kind: 'character', characterId: id };
  const panicked = isPanicked(id, state);
  const nearPanic = !panicked && state.paranoia === def.paranoiaLimit - 1;
  const revealed = view.loopState.revealedRoles[id] as RoleId | undefined;
  const trueRole = isMastermind ? (view.secretScenario?.hiddenRolesByCharacter[id] as RoleId | undefined) ?? 'person' : undefined;
  const forbidden = effectiveForbidden(id, state);
  const [inspect, setInspect] = useState<DOMRect>();

  let targetClass = '';
  if (selected) {
    const check = checkCardTarget(view, selected.deckId, selected.cardId, target);
    targetClass = check.legal ? 'is-target-ok' : 'is-target-bad';
  }
  const pickable = picker?.targets.some((t) => targetKey(t) === targetKey(target)) ?? false;

  const onClick = (event: ReactMouseEvent) => {
    event.stopPropagation();
    if (picker) {
      if (pickable) picker.onPick(target);
      return;
    }
    if (selected) {
      placeOn(target);
      return;
    }
    if (canAdjust) setPopover({ target, x: event.clientX, y: event.clientY });
  };

  return (
    <div
      ref={register}
      data-character={state.characterId}
      className={`tl-char ${state.alive ? '' : 'is-corpse'} ${panicked ? 'is-panicked' : ''} ${nearPanic ? 'is-near-panic' : ''} ${targetClass} ${pickable ? 'is-pickable' : ''} ${canAdjust ? 'is-adjustable' : ''}`}
      onClick={onClick}
      onContextMenu={(event) => {
        if (!canAdjust) return;
        event.preventDefault();
        event.stopPropagation();
        setPopover({ target, x: event.clientX, y: event.clientY });
      }}
      onMouseEnter={() => setHoverCharacter(id)}
      onMouseLeave={() => setHoverCharacter(undefined)}
      draggable={canAdjust}
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', id);
        event.dataTransfer.effectAllowed = 'move';
        setDrag({ characterId: id });
      }}
      onDragEnd={() => setDrag(undefined)}
      onDragOver={(event) => {
        if (!(selected && event.dataTransfer.types.includes('text/tl-card'))) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = 'move';
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes('text/tl-card')) return;
        event.preventDefault();
        event.stopPropagation();
        placeOn(target);
      }}
      title={`${def.nameZh}${state.alive ? '' : '（尸体）'}`}
    >
      <div className="tl-char-portrait">
        <img src={characterImage(id)} alt={def.nameZh} draggable={false} />
      </div>
      <div className="tl-char-plate">
        <span className="tl-char-name">{def.nameZh}</span>
        <div className="tl-char-tokens">
          <span className={`tl-tok tok-goodwill ${state.goodwill > 0 ? 'has' : ''}`} title={`好感 ${state.goodwill}`}>♥{state.goodwill}</span>
          <span className={`tl-tok tok-paranoia ${state.paranoia > 0 ? 'has' : ''}`} title={`不安 ${state.paranoia} / 临界 ${def.paranoiaLimit}`}>
            ✦{state.paranoia}<small>/{def.paranoiaLimit}</small>
          </span>
          <span className={`tl-tok tok-intrigue ${state.intrigue > 0 ? 'has' : ''}`} title={`阴谋 ${state.intrigue}`}>◆{state.intrigue}</span>
        </div>
      </div>
      <div className="tl-char-badges">
        {revealed && <span className="tl-role-badge" title={`已公开身份：${roleName(revealed)}`}>{ROLE_SHORT[revealed]}</span>}
        {trueRole && trueRole !== revealed && trueRole !== 'person' && (
          <span className="tl-role-secret" title={`机密身份：${roleName(trueRole)}`}>{ROLE_SHORT[trueRole]}</span>
        )}
        {state.extraGuardMarker && <span className="tl-mark" title="守护标记：抵消一次死亡">盾</span>}
        {state.forbiddenLocationsRevoked && <span className="tl-mark" title="本轮回禁入区已解除">解</span>}
        {state.incidentSuppressedThisLoop && <span className="tl-mark" title="本轮回作为犯人的事件不会触发">压</span>}
        {forbidden.length > 0 && (
          <span className="tl-mark tl-mark-forbid" title={`禁入：${forbidden.map((loc) => LOCATION_NAMES[loc]).join('、')}`}>禁</span>
        )}
      </div>
      <button
        type="button"
        className="tl-char-info"
        aria-label={`${def.nameZh} 详情`}
        onMouseEnter={(event) => setInspect(event.currentTarget.getBoundingClientRect())}
        onMouseLeave={() => setInspect(undefined)}
        onClick={(event) => {
          event.stopPropagation();
          setInspect((cur) => (cur ? undefined : event.currentTarget.getBoundingClientRect()));
        }}
      >
        i
      </button>
      <SlotStack target={target} compact />
      {!state.alive && <span className="tl-corpse-stamp">尸体</span>}
      {inspect && <CharacterInspect characterId={id} anchor={inspect} />}
    </div>
  );
}

function CharacterInspect({ characterId, anchor }: { readonly characterId: CharacterId; readonly anchor: DOMRect }) {
  const def = characterDef(characterId);
  const traitText: Record<string, string> = { student: '学生', boy: '少年', girl: '少女', adult: '大人', man: '男性', woman: '女性' };
  const width = 300;
  const left = Math.min(window.innerWidth - width - 12, Math.max(12, anchor.right + 8));
  const top = Math.min(window.innerHeight - 280, Math.max(56, anchor.top - 20));
  return createPortal(
    <div className="tl-inspect" style={{ left, top, width }} role="tooltip">
      <div className="tl-inspect-head">
        <img src={characterImage(characterId)} alt="" />
        <div>
          <strong>{def.nameZh}</strong>
          <span className="tl-muted">{def.nameEn}</span>
          <div className="tl-inspect-traits">
            {def.traits.map((trait) => <span key={trait} className="tl-tag">{traitText[trait] ?? trait}</span>)}
            <span className="tl-tag tl-tag-red">不安临界 {def.paranoiaLimit}</span>
          </div>
          {def.forbiddenLocations.length > 0 && (
            <span className="tl-inspect-forbid">禁入：{def.forbiddenLocations.map((loc) => LOCATION_NAMES[loc]).join('、')}</span>
          )}
        </div>
      </div>
      <ul className="tl-inspect-abilities">
        {def.abilities.map((ability) => (
          <li key={ability.id}>
            {ability.goodwillRank !== undefined
              ? <span className="tl-hearts">{'♥'.repeat(ability.goodwillRank)}</span>
              : <span className="tl-tag">被动</span>}
            {ability.timesPerLoop ? <span className="tl-tag">每轮 {ability.timesPerLoop} 次</span> : null}
            <p>{ability.descriptionZh}</p>
          </li>
        ))}
      </ul>
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------------------
// 行动牌叠挂槽位
// ---------------------------------------------------------------------------
function SlotStack({ target, compact = false }: { readonly target: CardTarget; readonly compact?: boolean }) {
  const { view, setZoomCard, dispatch, client } = useTable();
  const placed = cardsOnTarget(view, target);
  const showResolved = placed.length === 0 && phaseIndex(view.dayState.phase) >= phaseIndex('card_resolve') &&
    view.loopState.status === 'playing';
  const resolved: readonly ResolvedCard[] = showResolved
    ? view.dayState.lastResolvedCards.filter((card) => targetKey(card.target) === targetKey(target))
    : [];
  if (placed.length === 0 && resolved.length === 0) return null;
  const canUnplace = view.legalActions.includes('unplace_card');

  const chip = (card: PlacedCard) => {
    const mine = view.dayState.deckOwnership[card.ownerDeckId] === view.viewerSeat;
    const visible = card.cardId !== undefined;
    const showFace = card.faceUp && card.cardId;
    const src = showFace ? cardImage(card.cardId!) : cardBackImage(card.ownerDeckId);
    const name = card.cardId ? cardDef(card.cardId).nameZh : '暗置牌';
    const title = `${DECK_META[card.ownerDeckId].label} · ${card.faceUp ? name : visible ? `暗置：${name}` : '暗置（牌面未知）'}${mine && !card.faceUp && canUnplace ? ' · 点击撤回' : ''}`;
    return (
      <button
        key={card.slotId}
        type="button"
        className={`tl-slot tone-${DECK_META[card.ownerDeckId].tone} ${card.faceUp ? 'is-face' : 'is-back'} ${mine ? 'is-mine' : ''}`}
        title={title}
        onClick={(event) => {
          event.stopPropagation();
          if (mine && !card.faceUp && canUnplace) {
            dispatch({ type: 'unplace_card', slotId: card.slotId });
            client.toast(`已撤回 ${name}`, 'info');
            return;
          }
          if (card.cardId) setZoomCard(card.cardId);
        }}
      >
        <img src={src} alt={title} draggable={false} />
        {!card.faceUp && visible && <span className="tl-slot-peek">{name}</span>}
      </button>
    );
  };

  return (
    <div className={`tl-slots ${compact ? 'is-compact' : ''}`}>
      {placed.map(chip)}
      {resolved.map((card) => (
        <button
          key={card.slotId}
          type="button"
          className={`tl-slot tone-${DECK_META[card.ownerDeckId].tone} is-face is-resolved ${card.cancelled ? 'is-cancelled' : ''}`}
          title={`${DECK_META[card.ownerDeckId].label} · ${cardDef(card.cardId).nameZh}${card.cancelled ? '（被抵消）' : ''}`}
          onClick={(event) => {
            event.stopPropagation();
            setZoomCard(card.cardId);
          }}
        >
          <img src={cardImage(card.cardId)} alt="" draggable={false} />
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 移动预览发光虚线箭头
// ---------------------------------------------------------------------------
function MoveArrow({ boardRef, registry, preview, characterId }: {
  readonly boardRef: RefObject<HTMLDivElement | null>;
  readonly registry: RefRegistry;
  readonly preview: MovePreview | undefined;
  readonly characterId: CharacterId | undefined;
}) {
  const [geom, setGeom] = useState<{ x1: number; y1: number; x2: number; y2: number; w: number; h: number }>();
  useLayoutEffect(() => {
    if (!preview || !characterId || preview.target === preview.from) {
      setGeom(undefined);
      return;
    }
    const board = boardRef.current;
    const from = registry.get(`c:${characterId}`);
    const to = registry.get(`l:${preview.target}`);
    if (!board || !from || !to) return;
    const b = board.getBoundingClientRect();
    const f = from.getBoundingClientRect();
    const t = to.getBoundingClientRect();
    setGeom({
      x1: f.left + f.width / 2 - b.left, y1: f.top + f.height / 2 - b.top,
      x2: t.left + t.width / 2 - b.left, y2: t.top + t.height / 2 - b.top,
      w: b.width, h: b.height,
    });
  }, [preview, characterId, boardRef, registry]);
  if (!geom || !preview) return null;
  const blocked = preview.blockedByForbidden || preview.cancelledByForbid;
  const mx = (geom.x1 + geom.x2) / 2;
  const my = (geom.y1 + geom.y2) / 2;
  const dx = geom.x2 - geom.x1;
  const dy = geom.y2 - geom.y1;
  const len = Math.hypot(dx, dy) || 1;
  const bend = Math.min(80, len * 0.18);
  const cx = mx - (dy / len) * bend;
  const cy = my + (dx / len) * bend;
  return (
    <svg className={`tl-move-arrow ${blocked ? 'is-blocked' : ''}`} width={geom.w} height={geom.h} aria-hidden>
      <defs>
        <marker id="tl-arrow-head" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" className="tl-arrow-head" />
        </marker>
        <filter id="tl-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <path d={`M${geom.x1},${geom.y1} Q${cx},${cy} ${geom.x2},${geom.y2}`} className="tl-arrow-path" markerEnd="url(#tl-arrow-head)" filter="url(#tl-glow)" />
      <circle cx={geom.x1} cy={geom.y1} r="5" className="tl-arrow-origin" />
      {blocked && <text x={geom.x2} y={geom.y2 - 14} className="tl-arrow-text" textAnchor="middle">✕</text>}
      {preview.combined && !blocked && <text x={cx} y={cy - 8} className="tl-arrow-note" textAnchor="middle">合成</text>}
    </svg>
  );
}
