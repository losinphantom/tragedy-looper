import { cardDef, cardImage } from '../../lib/catalog';
import { DECK_META } from '../../lib/labels';
import { useTable } from './table-context';

const PRIORITY_TEXT: Record<number, string> = {
  1: '① 移动禁止优先结算',
  2: '② 移动牌合成后执行',
  3: '③ 其他禁止牌',
  4: '④ 其余效果牌',
};

export function CardZoom() {
  const { zoomCard, setZoomCard } = useTable();
  if (!zoomCard) return null;
  const def = cardDef(zoomCard);
  return (
    <div className="tl-zoom" onClick={() => setZoomCard(undefined)} role="dialog" aria-label={def.nameZh}>
      <div className="tl-zoom-card" onClick={(event) => event.stopPropagation()}>
        <img src={cardImage(zoomCard)} alt={def.nameZh} />
        <div className="tl-zoom-info">
          <span className={`tl-deck-pill tone-${DECK_META[def.deckId].tone}`}>{DECK_META[def.deckId].label}</span>
          <h3>{def.nameZh}</h3>
          <span className="tl-muted">{def.nameEn}</span>
          <ul>
            <li>{PRIORITY_TEXT[def.priority]}</li>
            {def.oncePerLoop && <li>每轮回限一次：结算后横置至下一轮回</li>}
            <li>{def.hasEffectOnLocation ? '可对地点生效' : '放在地点上无效果（虚张声势）'}</li>
          </ul>
          <button type="button" className="tl-btn tl-btn-small" onClick={() => setZoomCard(undefined)}>关闭</button>
        </div>
      </div>
    </div>
  );
}
