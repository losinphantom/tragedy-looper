import { useEffect, useState, type CSSProperties } from 'react';
import { DECK_IDS, type DeckId } from '@tragedy-looper/shared';
import { cardImage } from '../../lib/catalog';
import { DECK_META, SEAT_LABELS } from '../../lib/labels';
import { deckHand, ownedDecks, placeableDecks, type HandCard } from '../../lib/table-derive';
import { DecisionPanel } from './DecisionPanel';
import { useTable } from './table-context';

const STATUS_TEXT: Record<HandCard['status'], string> = {
  available: '',
  placed: '已暗置',
  exhausted: '本轮已用',
  removed: '剧本移除',
  unavailable: '不可用',
};

export function HandBar() {
  const { view } = useTable();
  const mine = ownedDecks(view);
  const placeable = placeableDecks(view);
  const [activeDeck, setActiveDeck] = useState<DeckId | undefined>(placeable[0] ?? mine[0]);

  // 牌组归属变化（3 人局领袖交接）或轮到另一副牌组出牌时，自动切到可出牌的牌组
  const placeableKey = placeable.join(',');
  const mineKey = mine.join(',');
  useEffect(() => {
    setActiveDeck((current) => {
      if (current && placeable.includes(current)) return current;
      if (placeable[0]) return placeable[0];
      return current && mine.includes(current) ? current : mine[0];
    });
  }, [placeableKey, mineKey]);

  return (
    <footer className="tl-handbar">
      <div className="tl-hand">
        {mine.length === 0 ? <PublicDecks /> : (
          <>
            <div className="tl-deck-tabs" role="tablist">
              {mine.map((deckId) => {
                const placed = view.dayState.placedCards.some((card) => card.ownerDeckId === deckId);
                return (
                  <button
                    key={deckId}
                    type="button"
                    role="tab"
                    aria-selected={activeDeck === deckId}
                    className={`tl-deck-tab tone-${DECK_META[deckId].tone} ${activeDeck === deckId ? 'is-active' : ''} ${placeable.includes(deckId) ? 'is-placeable' : ''}`}
                    onClick={() => setActiveDeck(deckId)}
                  >
                    <span className="tl-deck-swatch" />
                    <span>{DECK_META[deckId].label}</span>
                    <small>{view.hands[deckId].availableCount} 张{placed && view.mode === 'auto' && deckId !== 'mastermind' ? ' · 今日已出' : ''}</small>
                  </button>
                );
              })}
              {activeDeck && <HandHint canPlace={placeable.includes(activeDeck)} />}
            </div>
            {activeDeck && <HandCards deckId={activeDeck} canPlace={placeable.includes(activeDeck)} />}
          </>
        )}
      </div>
      <DecisionPanel />
    </footer>
  );
}

/** 牌组页签行右侧的操作提示：参与弹性布局，空间不足时自动省略而不压住页签 */
function HandHint({ canPlace }: { readonly canPlace: boolean }) {
  const { view, selected } = useTable();
  if (canPlace && selected) return null;
  const text = canPlace
    ? '选一张牌，点击或拖到棋盘上的角色 / 地点'
    : view.legalActions.includes('place_card') ? '这副牌组今日已出牌' : '当前不是你的盖牌时机';
  return <span className={`tl-hand-hint ${canPlace ? 'is-live' : ''}`} title={text}>{text}</span>;
}

function HandCards({ deckId, canPlace }: { readonly deckId: DeckId; readonly canPlace: boolean }) {
  const { view, selected, setSelected, setZoomCard } = useTable();
  const cards = deckHand(view, deckId);
  return (
    <div className={`tl-hand-cards tone-${DECK_META[deckId].tone}`} style={{ '--n': Math.max(cards.length, 1) } as CSSProperties}>
      {cards.map((card) => {
        const usable = canPlace && card.status === 'available';
        const isSelected = selected?.cardId === card.cardId;
        return (
          <button
            key={card.cardId}
            type="button"
            className={`tl-card status-${card.status} ${usable ? 'is-usable' : ''} ${isSelected ? 'is-selected' : ''}`}
            title={`${card.nameZh}${card.oncePerLoop ? '（每轮回限一次）' : ''}${STATUS_TEXT[card.status] ? ` · ${STATUS_TEXT[card.status]}` : ''}\n右键查看大图`}
            draggable={usable}
            onDragStart={(event) => {
              event.dataTransfer.setData('text/tl-card', card.cardId);
              event.dataTransfer.effectAllowed = 'move';
              setSelected({ deckId, cardId: card.cardId });
            }}
            onClick={() => {
              if (!usable) {
                setZoomCard(card.cardId);
                return;
              }
              setSelected(isSelected ? undefined : { deckId, cardId: card.cardId });
            }}
            onContextMenu={(event) => {
              event.preventDefault();
              setZoomCard(card.cardId);
            }}
          >
            <img src={cardImage(card.cardId)} alt={card.nameZh} draggable={false} />
            {card.oncePerLoop && <span className="tl-card-once" title="每轮回限一次">1/L</span>}
            {STATUS_TEXT[card.status] && <span className="tl-card-status">{STATUS_TEXT[card.status]}</span>}
          </button>
        );
      })}
    </div>
  );
}

function PublicDecks() {
  const { view } = useTable();
  return (
    <div className="tl-public-decks">
      {DECK_IDS.map((deckId) => {
        const hand = view.hands[deckId];
        return (
          <div key={deckId} className={`tl-public-deck tone-${DECK_META[deckId].tone}`}>
            <span className="tl-deck-swatch" />
            <strong>{DECK_META[deckId].label}</strong>
            <span className="tl-muted">{SEAT_LABELS[hand.ownerSeat]} · 手牌 {hand.availableCount} · 已耗尽 {hand.exhaustedCardIds.length}</span>
          </div>
        );
      })}
    </div>
  );
}
