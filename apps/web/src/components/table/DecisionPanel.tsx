import { useState, type ReactNode } from 'react';
import {
  DAY_PHASES, getNextLeaderSeat, type CharacterId, type LocationId, type PlotId, type TokenKind,
} from '@tragedy-looper/shared';
import { cardDef, characterName, incidentName, plotName } from '../../lib/catalog';
import { DECK_META, LOCATION_NAMES, PHASE_LABELS, SEAT_LABELS, TOKEN_LABELS } from '../../lib/labels';
import {
  mastermindAbilityOptions, phaseIndex, placeableDecks, turnStatus, type MastermindAbilityOption,
} from '../../lib/table-derive';
import type { CardTarget, PendingOf } from '../../lib/types';
import { GoodwillComposer } from './GoodwillComposer';
import { useTable } from './table-context';

function targetLabel(target: CardTarget): string {
  return target.kind === 'character' ? characterName(target.characterId) : LOCATION_NAMES[target.locationId];
}

export function DecisionPanel() {
  const { view } = useTable();
  const turn = turnStatus(view);
  return (
    <aside className={`tl-decision ${turn.mine ? 'is-mine' : ''}`} aria-label="阶段决策">
      <div className="tl-decision-head">
        <span className="tl-kicker">{turn.mine ? 'YOUR MOVE' : 'STATUS'}</span>
        <strong>{turn.text}</strong>
      </div>
      <div className="tl-decision-body">
        <DecisionBody />
      </div>
    </aside>
  );
}

function DecisionBody() {
  const { view, isMastermind } = useTable();
  const pending = view.dayState.pendingDecision;
  if (view.loopState.status !== 'playing') {
    return <p className="tl-muted">请在弹出的结算面板中继续。</p>;
  }
  if (view.mode === 'manual') {
    return isMastermind ? <ManualControls /> : <ManualProtagonist />;
  }
  if (pending) {
    switch (pending.kind) {
      case 'waiting_for_mastermind':
        return <Waiting text="剧作家正在处理，请稍候。" />;
      case 'transfer_deck_to_next_leader':
        return <TransferDeck pending={pending} />;
      case 'choose_henchman_location':
        return <HenchmanChoice pending={pending} />;
      case 'cultist_ignore_forbid_intrigue':
        return <CultistChoice pending={pending} />;
      case 'resolve_goodwill_refusal':
        return <GoodwillRefusal pending={pending} />;
      case 'informer_reveal_subplot':
        return <InformerChoice pending={pending} />;
      case 'resolve_incident_choice':
        return <IncidentChoice pending={pending} />;
      case 'choose_serial_killer_order':
        return <SerialKillerOrder pending={pending} />;
      case 'resolve_day_end_optional':
        return <DayEndOptional pending={pending} />;
    }
  }
  const phase = view.dayState.phase;
  if (phase === 'mastermind_abilities' && view.legalActions.includes('end_mastermind_abilities')) return <MastermindAbilities />;
  if (phase === 'goodwill_abilities' && view.legalActions.includes('end_goodwill_abilities')) return <GoodwillPhase />;
  if (view.legalActions.includes('place_card')) return <PlaceHint />;
  return <Waiting text="等待其他玩家行动。" />;
}

function Waiting({ text }: { readonly text: string }) {
  const { view, canAdjust, dispatch } = useTable();
  return (
    <div className="tl-waiting-line">
      <span className="tl-pulse-dot" />
      <span>{text}</span>
      {canAdjust && view.canUndo && (
        <button type="button" className="tl-btn tl-btn-small tl-btn-ghost" onClick={() => dispatch({ type: 'undo' })}>撤销修正</button>
      )}
    </div>
  );
}

function Actions({ children }: { readonly children: ReactNode }) {
  return <div className="tl-decision-actions">{children}</div>;
}

// ---------------------------------------------------------------------------
// 盖牌提示
// ---------------------------------------------------------------------------
function PlaceHint() {
  const { view, selected, setSelected } = useTable();
  const decks = placeableDecks(view);
  const mmPlaced = view.dayState.placedCards.filter((card) => card.ownerDeckId === 'mastermind').length;
  const isMm = view.dayState.phase === 'mastermind_play';
  return (
    <div className="tl-place-hint">
      {isMm ? (
        <p>暗置 3 张剧作家行动牌，同一目标至多 1 张。已暗置 <b>{mmPlaced}</b> / 3，第 3 张落下后自动交给主角。</p>
      ) : (
        <p>
          从 {decks.map((deck) => <span key={deck} className={`tl-deck-pill tone-${DECK_META[deck].tone}`}>{DECK_META[deck].short}</span>)} 各暗置 1 张；
          可与剧作家牌叠放，不可与其他主角牌叠放。
        </p>
      )}
      {selected ? (
        <Actions>
          <span className="tl-selected-pill">已选：{cardDef(selected.cardId).nameZh}</span>
          <button type="button" className="tl-btn tl-btn-small tl-btn-ghost" onClick={() => setSelected(undefined)}>取消选择</button>
        </Actions>
      ) : <p className="tl-muted">点击己方已暗置的牌可撤回（顺位交出前）。</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 剧作家能力阶段
// ---------------------------------------------------------------------------
function MastermindAbilities() {
  const { view, dispatch, setPicker } = useTable();
  const options = mastermindAbilityOptions(view);
  const [delta, setDelta] = useState<1 | -1>(1);

  const fire = (option: MastermindAbilityOption, target: CardTarget) => {
    dispatch({
      type: 'use_mastermind_ability', abilityKind: option.kind, target,
      ...(option.sourceCharacterId ? { sourceCharacterId: option.sourceCharacterId } : {}),
      ...(option.needsDelta ? { paranoiaDelta: delta } : {}),
    });
    setPicker(undefined);
  };

  return (
    <div className="tl-ability-list">
      {options.length === 0 && <p className="tl-muted">当前没有可发动的剧作家能力。</p>}
      {options.map((option) => (
        <div key={`${option.kind}:${option.sourceCharacterId ?? ''}`} className={`tl-ability-row ${option.used ? 'is-used' : ''}`}>
          <div>
            <strong>{option.label}</strong>
            <small>{option.used ? '今日已发动' : option.detail}</small>
          </div>
          {!option.used && option.targets.length > 0 && (
            <div className="tl-chip-row">
              {option.needsDelta && (
                <>
                  <button type="button" className={`tl-chip ${delta === 1 ? 'is-active' : ''}`} onClick={() => setDelta(1)}>+1</button>
                  <button type="button" className={`tl-chip ${delta === -1 ? 'is-active' : ''}`} onClick={() => setDelta(-1)}>-1</button>
                </>
              )}
              <button
                type="button"
                className="tl-btn tl-btn-small tl-btn-crimson"
                onClick={() => setPicker({ label: `${option.label}：在棋盘上点选目标`, targets: option.targets, onPick: (target) => fire(option, target) })}
              >
                选目标
              </button>
            </div>
          )}
        </div>
      ))}
      <Actions>
        <button type="button" className="tl-btn tl-btn-primary" onClick={() => dispatch({ type: 'end_mastermind_abilities' })}>结束剧作家能力阶段</button>
      </Actions>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 领袖好感能力阶段
// ---------------------------------------------------------------------------
function GoodwillPhase() {
  const { dispatch } = useTable();
  const [open, setOpen] = useState(false);
  return (
    <div>
      <p>作为当日领袖，你可以依次发动存活角色的好感能力（剧作家可能依身份拒绝）。</p>
      <Actions>
        <button type="button" className="tl-btn tl-btn-primary" onClick={() => setOpen(true)}>发动好感能力…</button>
        <button type="button" className="tl-btn" onClick={() => dispatch({ type: 'end_goodwill_abilities' })}>结束好感阶段</button>
      </Actions>
      {open && <GoodwillComposer onClose={() => setOpen(false)} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3 人局领袖交接牌组
// ---------------------------------------------------------------------------
function TransferDeck({ pending }: { readonly pending: PendingOf<'transfer_deck_to_next_leader'> }) {
  const { view, dispatch } = useTable();
  if (!view.legalActions.includes('transfer_deck_to_next_leader')) {
    return <Waiting text={`${SEAT_LABELS[pending.actorSeat]} 正在选择移交给 ${SEAT_LABELS[pending.nextLeaderSeat]} 的牌组。`} />;
  }
  return (
    <div>
      <p>你将卸任领袖，请选择 1 副牌组交给新领袖 {SEAT_LABELS[pending.nextLeaderSeat]}：</p>
      <Actions>
        {pending.transferableDeckIds.map((deckId) => (
          <button key={deckId} type="button" className={`tl-btn tone-${DECK_META[deckId].tone}`} onClick={() => dispatch({ type: 'transfer_deck_to_next_leader', deckId })}>
            移交{DECK_META[deckId].label}
          </button>
        ))}
      </Actions>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 剧作家私有待决
// ---------------------------------------------------------------------------
function HenchmanChoice({ pending }: { readonly pending: PendingOf<'choose_henchman_location'> }) {
  const { dispatch } = useTable();
  return (
    <div>
      <p>选择「手下」本轮回的初始地点：</p>
      <Actions>
        {pending.allowedLocations.map((loc) => (
          <button key={loc} type="button" className="tl-btn tl-btn-crimson" onClick={() => dispatch({ type: 'choose_henchman_location', locationId: loc })}>
            {LOCATION_NAMES[loc]}
          </button>
        ))}
      </Actions>
    </div>
  );
}

function CultistChoice({ pending }: { readonly pending: PendingOf<'cultist_ignore_forbid_intrigue'> }) {
  const { dispatch } = useTable();
  return (
    <div>
      <p>邪教徒（{characterName(pending.cultistCharacterId)}）可忽略 {LOCATION_NAMES[pending.affectedLocation]} 的阴谋禁止。</p>
      <Actions>
        <button type="button" className="tl-btn tl-btn-crimson" onClick={() => dispatch({ type: 'resolve_cultist_forbid_intrigue', ignore: true })}>发动（忽略禁止）</button>
        <button type="button" className="tl-btn" onClick={() => dispatch({ type: 'resolve_cultist_forbid_intrigue', ignore: false })}>不发动</button>
      </Actions>
    </div>
  );
}

function GoodwillRefusal({ pending }: { readonly pending: PendingOf<'resolve_goodwill_refusal'> }) {
  const { dispatch } = useTable();
  const req = pending.request;
  const detail = [
    req.targetCharacterId && `目标：${characterName(req.targetCharacterId)}`,
    req.targetLocationId && `地点：${LOCATION_NAMES[req.targetLocationId]}`,
    req.paranoiaDelta && `不安 ${req.paranoiaDelta > 0 ? '+1' : '-1'}`,
    req.recoverCardId && `回收：${cardDef(req.recoverCardId).nameZh}`,
    req.incidentDay && `第 ${req.incidentDay} 天事件`,
    req.namedSubplotId && `点名支线：${plotName(req.namedSubplotId)}`,
  ].filter(Boolean).join(' · ');
  return (
    <div>
      <p>领袖申请发动 <b>{characterName(req.characterId)}</b> 的好感能力。{detail && <span className="tl-muted"> {detail}</span>}</p>
      <Actions>
        <button type="button" className="tl-btn tl-btn-primary" disabled={!pending.canAccept} onClick={() => dispatch({ type: 'respond_goodwill_refusal', accept: true })}>允许生效</button>
        <button type="button" className="tl-btn tl-btn-crimson" disabled={!pending.canRefuse} onClick={() => dispatch({ type: 'respond_goodwill_refusal', accept: false })}>
          {pending.canAccept ? '拒绝' : '强制拒绝'}
        </button>
      </Actions>
    </div>
  );
}

function InformerChoice({ pending }: { readonly pending: PendingOf<'informer_reveal_subplot'> }) {
  const { dispatch } = useTable();
  return (
    <div>
      <p>领袖点名「{plotName(pending.namedSubplotId)}」。请选择 1 条其他生效支线公开：</p>
      <Actions>
        {pending.candidateSubplotIds.map((id: PlotId) => (
          <button key={id} type="button" className="tl-btn tl-btn-crimson" onClick={() => dispatch({ type: 'informer_select_subplot', revealedSubplotId: id })}>
            {plotName(id)}
          </button>
        ))}
      </Actions>
    </div>
  );
}

function IncidentChoice({ pending }: { readonly pending: PendingOf<'resolve_incident_choice'> }) {
  const { dispatch, setPicker } = useTable();
  const [primary, setPrimary] = useState<CharacterId>();
  const [secondary, setSecondary] = useState<CharacterId>();
  const [location, setLocation] = useState<LocationId>();
  const [token, setToken] = useState<TokenKind>();
  const needsToken = pending.incidentId === 'butterfly_effect';
  const ready = (!pending.candidateCharacterIds?.length || primary) && (!pending.secondaryCharacterIds?.length || secondary) &&
    (!pending.candidateLocations?.length || location) && (!needsToken || token) &&
    !(primary && secondary && primary === secondary);
  return (
    <div className="tl-incident-choice">
      <p>第 {pending.day} 天「{incidentName(pending.incidentId)}」（犯人：{characterName(pending.culpritId)}）需要选择结算目标。</p>
      {pending.candidateCharacterIds && pending.candidateCharacterIds.length > 0 && (
        <div className="tl-chip-row">
          <span className="tl-option-label">目标</span>
          {pending.candidateCharacterIds.map((id) => (
            <button key={id} type="button" className={`tl-chip ${primary === id ? 'is-active' : ''}`} onClick={() => setPrimary(id)}>{characterName(id)}</button>
          ))}
          <button type="button" className="tl-chip" onClick={() => setPicker({ label: '在棋盘上点选事件目标', targets: pending.candidateCharacterIds!.map((id) => ({ kind: 'character', characterId: id })), onPick: (t) => { if (t.kind === 'character') setPrimary(t.characterId); setPicker(undefined); } })}>棋盘点选</button>
        </div>
      )}
      {pending.secondaryCharacterIds && pending.secondaryCharacterIds.length > 0 && (
        <div className="tl-chip-row">
          <span className="tl-option-label">第二目标</span>
          {pending.secondaryCharacterIds.map((id) => (
            <button key={id} type="button" className={`tl-chip ${secondary === id ? 'is-active' : ''}`} onClick={() => setSecondary(id)}>{characterName(id)}</button>
          ))}
        </div>
      )}
      {pending.candidateLocations && pending.candidateLocations.length > 0 && (
        <div className="tl-chip-row">
          <span className="tl-option-label">地点</span>
          {pending.candidateLocations.map((loc) => (
            <button key={loc} type="button" className={`tl-chip ${location === loc ? 'is-active' : ''}`} onClick={() => setLocation(loc)}>{LOCATION_NAMES[loc]}</button>
          ))}
        </div>
      )}
      {needsToken && (
        <div className="tl-chip-row">
          <span className="tl-option-label">指示物</span>
          {(['paranoia', 'goodwill', 'intrigue'] as const).map((kind) => (
            <button key={kind} type="button" className={`tl-chip ${token === kind ? 'is-active' : ''}`} onClick={() => setToken(kind)}>{TOKEN_LABELS[kind]}</button>
          ))}
        </div>
      )}
      <Actions>
        <button
          type="button"
          className="tl-btn tl-btn-crimson"
          disabled={!ready}
          onClick={() => dispatch({
            type: 'resolve_incident_choice',
            ...(primary ? { targetCharacterId: primary } : {}),
            ...(secondary ? { secondaryCharacterId: secondary } : {}),
            ...(location ? { targetLocationId: location } : {}),
            ...(token ? { tokenType: token } : {}),
          })}
        >
          结算事件
        </button>
      </Actions>
    </div>
  );
}

function SerialKillerOrder({ pending }: { readonly pending: PendingOf<'choose_serial_killer_order'> }) {
  const { dispatch } = useTable();
  return (
    <div>
      <p>多名连环杀手同时触发，选择先结算的一名：</p>
      <Actions>
        {pending.candidateSerialKillers.map((entry) => (
          <button key={entry.characterId} type="button" className="tl-btn tl-btn-crimson" onClick={() => dispatch({ type: 'choose_serial_killer_order', characterId: entry.characterId })}>
            {characterName(entry.characterId)} → {characterName(entry.victimId)}
          </button>
        ))}
      </Actions>
    </div>
  );
}

const DAY_END_LABELS: Record<string, string> = {
  killer_kill_key_person: '杀手击杀关键人物',
  killer_kill_protagonists: '杀手击杀主角',
  loved_one_kill_protagonists: '病娇恋人击杀主角',
  time_traveler_low_goodwill_loss: '时间旅行者好感不足败北',
};

function DayEndOptional({ pending }: { readonly pending: PendingOf<'resolve_day_end_optional'> }) {
  const { dispatch } = useTable();
  return (
    <div>
      <p>夜间可选能力：</p>
      <Actions>
        {pending.options.map((option) => (
          <button
            key={`${option.kind}:${option.sourceCharacterId}`}
            type="button"
            className="tl-btn tl-btn-crimson"
            onClick={() => dispatch({ type: 'resolve_day_end_ability', choice: { kind: option.kind, sourceCharacterId: option.sourceCharacterId } })}
          >
            {DAY_END_LABELS[option.kind]}（{characterName(option.sourceCharacterId)}
            {option.kind === 'killer_kill_key_person' ? ` → ${characterName(option.targetCharacterId)}` : ''}）
          </button>
        ))}
        <button type="button" className="tl-btn" onClick={() => dispatch({ type: 'resolve_day_end_ability', choice: 'skip' })}>不发动</button>
      </Actions>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 人工主持桌
// ---------------------------------------------------------------------------
function ManualProtagonist() {
  const { view } = useTable();
  if (view.legalActions.includes('place_card')) {
    return <p>人工桌：选择手牌并点击棋盘目标暗置，剧作家会统一翻牌并口头裁定结算。</p>;
  }
  return <Waiting text="剧作家正在主持当前阶段。" />;
}

function ManualControls() {
  const { view, dispatch } = useTable();
  const [exhaust, setExhaust] = useState(true);
  const { dayState, loopState } = view;
  const anyFaceDown = dayState.placedCards.some((card) => !card.faceUp);
  const idx = phaseIndex(dayState.phase);
  const lastDay = dayState.currentDay >= loopState.daysPerLoop;

  const advance = () => {
    if (dayState.phase !== 'day_end') {
      const next = DAY_PHASES[idx + 1];
      if (next) dispatch({ type: 'manual_set_phase', phase: next });
      return;
    }
    if (lastDay) return;
    dispatch({
      type: 'manual_set_phase', phase: 'day_start', day: dayState.currentDay + 1,
      leaderSeat: getNextLeaderSeat(view.playerCount, dayState.leaderSeat),
    });
  };
  const nextLabel = dayState.phase === 'day_end'
    ? (lastDay ? '已是最后一天' : `进入第 ${dayState.currentDay + 1} 天`)
    : `推进到 ${PHASE_LABELS[DAY_PHASES[idx + 1]!].short}`;

  return (
    <div className="tl-manual-controls">
      <div className="tl-manual-grid">
        <button type="button" className="tl-btn tl-btn-crimson" disabled={!view.legalActions.includes('manual_reveal_cards') || !anyFaceDown} onClick={() => dispatch({ type: 'manual_reveal_cards' })}>统一翻牌</button>
        <button type="button" className="tl-btn" disabled={!view.legalActions.includes('manual_clear_cards')} onClick={() => dispatch({ type: 'manual_clear_cards', exhaustOncePerLoop: exhaust })} title={anyFaceDown ? '请先统一翻牌' : '收回桌面行动牌'}>收牌</button>
        <button type="button" className="tl-btn tl-btn-primary" disabled={dayState.phase === 'day_end' && lastDay} onClick={advance}>{nextLabel}</button>
        <button type="button" className="tl-btn" disabled={!view.canUndo} onClick={() => dispatch({ type: 'undo' })}>撤销</button>
      </div>
      <label className="tl-toggle-line">
        <input type="checkbox" checked={exhaust} onChange={(event) => setExhaust(event.target.checked)} />
        <span>收牌时横置「每轮回限一次」牌</span>
      </label>
      <EndLoopMenu />
    </div>
  );
}

function EndLoopMenu() {
  const { dispatch, view } = useTable();
  const [open, setOpen] = useState(false);
  if (!view.legalActions.includes('manual_end_loop')) return null;
  return (
    <div className="tl-endloop">
      <button type="button" className="tl-btn tl-btn-small tl-btn-ghost" onClick={() => setOpen((v) => !v)}>宣告本轮回结果 ▾</button>
      {open && (
        <div className="tl-chip-row">
          <button type="button" className="tl-chip" onClick={() => { setOpen(false); dispatch({ type: 'manual_end_loop', outcome: 'protagonists_win' }); }}>主角胜利</button>
          <button type="button" className="tl-chip" onClick={() => { setOpen(false); dispatch({ type: 'manual_end_loop', outcome: 'protagonists_killed' }); }}>主角死亡败北</button>
          <button type="button" className="tl-chip" onClick={() => { setOpen(false); dispatch({ type: 'manual_end_loop', outcome: 'rule_loss' }); }}>规则败北</button>
        </div>
      )}
    </div>
  );
}

