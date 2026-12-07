import { useMemo, useState } from 'react';
import type { ActionCardId, CharacterId, LocationId, PlotId } from '@tragedy-looper/shared';
import { cardDef, characterImage, characterName, incidentName, plotName } from '../../lib/catalog';
import { LOCATION_NAMES } from '../../lib/labels';
import {
  candidateSubplots, goodwillAbilityOptions, goodwillCharacterCandidates, goodwillParams, incidentSchedule,
  type GoodwillAbilityOption,
} from '../../lib/table-derive';
import { useTable } from './table-context';

/** 领袖好感能力编排浮层：选角色能力 → 按效果码补齐参数 → 提交服务端裁定 */
export function GoodwillComposer({ onClose }: { readonly onClose: () => void }) {
  const { view, dispatch, setPicker } = useTable();
  const options = goodwillAbilityOptions(view);
  const [choice, setChoice] = useState<GoodwillAbilityOption>();
  const [target, setTarget] = useState<CharacterId>();
  const [targetLocation, setTargetLocation] = useState<LocationId>();
  const [delta, setDelta] = useState<1 | -1>(-1);
  const [recover, setRecover] = useState<ActionCardId>();
  const [incidentDay, setIncidentDay] = useState<number>();
  const [subplot, setSubplot] = useState<PlotId>();

  const params = choice ? goodwillParams(choice.ability.effectCode) : [];
  const candidates = choice ? goodwillCharacterCandidates(view, choice.characterId, choice.ability.effectCode) : [];
  const leaderDecks = useMemo(() => (['deck_0', 'deck_1', 'deck_2'] as const).filter((deck) => view.dayState.deckOwnership[deck] === view.dayState.leaderSeat), [view]);
  const recoverable = leaderDecks.flatMap((deck) => view.hands[deck].exhaustedCardIds);
  const schedule = incidentSchedule(view);
  const incidentDays = choice?.ability.effectCode === 'reveal_incident_culprit_occurred_this_loop'
    ? schedule.filter((row) => row.outcome && row.outcome !== 'not_triggered')
    : schedule;
  const sourceLoc = choice ? view.dayState.characters[choice.characterId]?.location : undefined;

  const pick = (option: GoodwillAbilityOption) => {
    setChoice(option);
    setTarget(undefined);
    setTargetLocation(undefined);
    setRecover(undefined);
    setIncidentDay(undefined);
    setSubplot(undefined);
  };

  const ready = choice && params.every((param) => {
    switch (param) {
      case 'character': return target !== undefined;
      case 'location_or_character': return target !== undefined || targetLocation !== undefined;
      case 'paranoia_delta': return true;
      case 'recover_card': return recover !== undefined;
      case 'incident_day': return incidentDay !== undefined;
      case 'subplot': return subplot !== undefined;
    }
  });

  const submit = () => {
    if (!choice || !ready) return;
    dispatch({
      type: 'request_goodwill_ability',
      characterId: choice.characterId,
      abilityId: choice.ability.id,
      ...(target ? { targetCharacterId: target } : {}),
      ...(!target && targetLocation ? { targetLocationId: targetLocation } : {}),
      ...(params.includes('paranoia_delta') ? { paranoiaDelta: delta } : {}),
      ...(recover ? { recoverCardId: recover } : {}),
      ...(incidentDay !== undefined ? { incidentDay } : {}),
      ...(subplot ? { namedSubplotId: subplot } : {}),
    });
    setPicker(undefined);
    onClose();
  };

  return (
    <div className="tl-sheet tl-goodwill-sheet" role="dialog" aria-label="发动好感能力">
      <div className="tl-sheet-head">
        <div>
          <span className="tl-kicker">GOODWILL ABILITY</span>
          <h3>发动角色好感能力</h3>
        </div>
        <button type="button" className="tl-btn tl-btn-small tl-btn-ghost" onClick={() => { setPicker(undefined); onClose(); }}>关闭</button>
      </div>
      <div className="tl-sheet-body tl-goodwill-grid">
        <div className="tl-goodwill-list">
          {options.length === 0 && <p className="tl-muted">场上没有可发动好感能力的存活角色。</p>}
          {options.map((option) => (
            <button
              key={`${option.characterId}:${option.ability.id}`}
              type="button"
              disabled={!option.ready}
              className={`tl-goodwill-option ${choice?.ability.id === option.ability.id && choice.characterId === option.characterId ? 'is-active' : ''}`}
              onClick={() => pick(option)}
            >
              <img src={characterImage(option.characterId)} alt="" />
              <span className="tl-goodwill-text">
                <strong>{characterName(option.characterId)} <span className="tl-hearts">{'♥'.repeat(option.ability.goodwillRank ?? 0)}</span></strong>
                <small>{option.ability.descriptionZh}</small>
              </span>
              {!option.ready && <span className="tl-tag">{option.reason}</span>}
            </button>
          ))}
        </div>
        <div className="tl-goodwill-params">
          {!choice && <p className="tl-muted">← 先选择一项可用能力</p>}
          {choice && params.length === 0 && <p>该能力无需额外目标。</p>}
          {(params.includes('character') || params.includes('location_or_character')) && (
            <div className="tl-param">
              <span className="tl-option-label">目标角色</span>
              <div className="tl-chip-row">
                {candidates.map((id) => (
                  <button key={id} type="button" className={`tl-chip ${target === id ? 'is-active' : ''}`} onClick={() => { setTarget(id); setTargetLocation(undefined); }}>{characterName(id)}</button>
                ))}
                {candidates.length === 0 && <span className="tl-muted">无符合条件的目标</span>}
              </div>
              {candidates.length > 0 && (
                <button
                  type="button"
                  className="tl-btn tl-btn-small tl-btn-ghost"
                  onClick={() => setPicker({
                    label: '在棋盘上点选好感能力目标',
                    targets: candidates.map((id) => ({ kind: 'character', characterId: id })),
                    onPick: (t) => { if (t.kind === 'character') setTarget(t.characterId); setPicker(undefined); },
                  })}
                >
                  在棋盘上点选
                </button>
              )}
            </div>
          )}
          {params.includes('location_or_character') && sourceLoc && (
            <div className="tl-param">
              <span className="tl-option-label">或目标地点</span>
              <button type="button" className={`tl-chip ${targetLocation === sourceLoc ? 'is-active' : ''}`} onClick={() => { setTargetLocation(sourceLoc); setTarget(undefined); }}>
                {LOCATION_NAMES[sourceLoc]}
              </button>
            </div>
          )}
          {params.includes('paranoia_delta') && (
            <div className="tl-param">
              <span className="tl-option-label">不安</span>
              <button type="button" className={`tl-chip ${delta === -1 ? 'is-active' : ''}`} onClick={() => setDelta(-1)}>移除 1</button>
              <button type="button" className={`tl-chip ${delta === 1 ? 'is-active' : ''}`} onClick={() => setDelta(1)}>放置 1</button>
            </div>
          )}
          {params.includes('recover_card') && (
            <div className="tl-param">
              <span className="tl-option-label">回收已耗尽的牌</span>
              <div className="tl-chip-row">
                {recoverable.map((id) => (
                  <button key={id} type="button" className={`tl-chip ${recover === id ? 'is-active' : ''}`} onClick={() => setRecover(id)}>{cardDef(id).nameZh}</button>
                ))}
                {recoverable.length === 0 && <span className="tl-muted">领袖牌组没有已耗尽的牌</span>}
              </div>
            </div>
          )}
          {params.includes('incident_day') && (
            <div className="tl-param">
              <span className="tl-option-label">事件日</span>
              <div className="tl-chip-row">
                {incidentDays.map((row) => (
                  <button key={row.day} type="button" className={`tl-chip ${incidentDay === row.day ? 'is-active' : ''}`} onClick={() => setIncidentDay(row.day)}>
                    D{row.day} {incidentName(row.incidentId)}
                  </button>
                ))}
                {incidentDays.length === 0 && <span className="tl-muted">本轮回尚无可调查的事件</span>}
              </div>
            </div>
          )}
          {params.includes('subplot') && (
            <div className="tl-param">
              <span className="tl-option-label">点名一条支线</span>
              <div className="tl-chip-row">
                {candidateSubplots(view).map((id) => (
                  <button key={id} type="button" className={`tl-chip ${subplot === id ? 'is-active' : ''}`} onClick={() => setSubplot(id)}>{plotName(id)}</button>
                ))}
              </div>
            </div>
          )}
          {choice && (
            <div className="tl-decision-actions">
              <button type="button" className="tl-btn tl-btn-primary" disabled={!ready} onClick={submit}>提交申请</button>
              <span className="tl-muted">提交后无论剧作家是否拒绝，均消耗今日次数。</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
