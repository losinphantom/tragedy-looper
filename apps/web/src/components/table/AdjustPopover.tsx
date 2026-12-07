import { useEffect, useRef } from 'react';
import { LOCATION_IDS, type RoleId, type TokenKind } from '@tragedy-looper/shared';
import { characterDef, roleName } from '../../lib/catalog';
import { LOCATION_NAMES, TOKEN_LABELS } from '../../lib/labels';
import { effectiveForbidden } from '../../lib/table-derive';
import type { ActionDraft, CardTarget } from '../../lib/types';
import { useTable } from './table-context';

const GM_REASON = 'GM 悬浮微调修正';

/** 人工桌 / GM Override 专用轻巧悬浮微调条：取代满屏常驻 +1/-1 按钮 */
export function AdjustPopover() {
  const { popover, setPopover, view, dispatch, canAdjust } = useTable();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!popover) return undefined;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setPopover(undefined);
    };
    const timer = setTimeout(() => window.addEventListener('mousedown', onDown), 0);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('mousedown', onDown);
    };
  }, [popover, setPopover]);

  if (!popover || !canAdjust) return null;
  const manual = view.mode === 'manual';
  const target = popover.target;

  const adjust = (tokenType: TokenKind, delta: number) => {
    const draft: ActionDraft = manual
      ? { type: 'manual_adjust_token', target, tokenType, delta }
      : { type: 'gm_override_adjust_token', target, tokenType, delta, reason: GM_REASON };
    dispatch(draft);
  };

  const width = 248;
  const left = Math.min(window.innerWidth - width - 10, Math.max(10, popover.x + 12));
  const top = Math.min(window.innerHeight - 300, Math.max(56, popover.y - 40));

  return (
    <div ref={ref} className={`tl-popover ${manual ? 'is-manual' : 'is-gm'}`} style={{ left, top, width }} role="dialog">
      <div className="tl-popover-head">
        <span className="tl-kicker">{manual ? 'MANUAL' : 'GM OVERRIDE'}</span>
        <strong>{target.kind === 'character' ? characterDef(target.characterId).nameZh : LOCATION_NAMES[target.locationId]}</strong>
        <button type="button" className="tl-x" onClick={() => setPopover(undefined)} aria-label="关闭">×</button>
      </div>
      {target.kind === 'character' ? <CharacterAdjust target={target} adjust={adjust} manual={manual} /> : (
        <TokenRow label={TOKEN_LABELS.intrigue} value={view.dayState.locationIntrigue[target.locationId]} onChange={(d) => adjust('intrigue', d)} tone="intrigue" />
      )}
      {!manual && <p className="tl-popover-note">所有修正将记入公开审计日志并可一键撤销。</p>}
    </div>
  );
}

function CharacterAdjust({ target, adjust, manual }: {
  readonly target: Extract<CardTarget, { kind: 'character' }>;
  readonly adjust: (token: TokenKind, delta: number) => void;
  readonly manual: boolean;
}) {
  const { view, dispatch, moveCharacter } = useTable();
  const id = target.characterId;
  const state = view.dayState.characters[id];
  if (!state) return null;
  const forbidden = effectiveForbidden(id, state);
  const trueRole = (view.secretScenario?.hiddenRolesByCharacter[id] as RoleId | undefined) ?? 'person';
  const revealed = view.loopState.revealedRoles[id] !== undefined;

  const setAlive = (alive: boolean) => dispatch(manual
    ? { type: 'manual_set_character_alive', characterId: id, alive }
    : { type: 'gm_override_set_character_alive', characterId: id, alive, reason: GM_REASON });
  const setMarker = (patch: { extraGuardMarker?: boolean; forbiddenLocationsRevoked?: boolean; incidentSuppressedThisLoop?: boolean }) =>
    dispatch(manual
      ? { type: 'manual_set_character_marker', characterId: id, ...patch }
      : { type: 'gm_override_set_marker', characterId: id, ...patch, reason: GM_REASON });

  return (
    <>
      <TokenRow label="不安" value={state.paranoia} suffix={`/${characterDef(id).paranoiaLimit}`} onChange={(d) => adjust('paranoia', d)} tone="paranoia" />
      <TokenRow label="好感" value={state.goodwill} onChange={(d) => adjust('goodwill', d)} tone="goodwill" />
      <TokenRow label="阴谋" value={state.intrigue} onChange={(d) => adjust('intrigue', d)} tone="intrigue" />
      <div className="tl-popover-row">
        <span>位置</span>
        <div className="tl-loc-picker">
          {LOCATION_IDS.map((loc) => (
            <button
              key={loc}
              type="button"
              className={`${state.location === loc ? 'is-current' : ''} ${forbidden.includes(loc) ? 'is-forbidden' : ''}`}
              title={forbidden.includes(loc) ? '禁入区（仍可强制修正）' : undefined}
              onClick={() => moveCharacter(id, loc)}
            >
              {LOCATION_NAMES[loc]}
            </button>
          ))}
        </div>
      </div>
      <div className="tl-popover-toggles">
        <button type="button" className={`tl-chip ${state.alive ? '' : 'is-active is-danger'}`} onClick={() => setAlive(!state.alive)}>
          {state.alive ? '设为尸体' : '复活'}
        </button>
        <button type="button" className={`tl-chip ${state.extraGuardMarker ? 'is-active' : ''}`} onClick={() => setMarker({ extraGuardMarker: !state.extraGuardMarker })}>守护</button>
        <button type="button" className={`tl-chip ${state.forbiddenLocationsRevoked ? 'is-active' : ''}`} onClick={() => setMarker({ forbiddenLocationsRevoked: !state.forbiddenLocationsRevoked })}>解禁</button>
        <button type="button" className={`tl-chip ${state.incidentSuppressedThisLoop ? 'is-active' : ''}`} onClick={() => setMarker({ incidentSuppressedThisLoop: !state.incidentSuppressedThisLoop })}>压制</button>
      </div>
      {manual && !revealed && (
        <button type="button" className="tl-btn tl-btn-small tl-btn-crimson tl-full" onClick={() => dispatch({ type: 'manual_reveal_info', revealRole: { characterId: id, roleId: trueRole } })}>
          公开真实身份：{roleName(trueRole)}
        </button>
      )}
    </>
  );
}

function TokenRow({ label, value, suffix, onChange, tone }: {
  readonly label: string;
  readonly value: number;
  readonly suffix?: string;
  readonly onChange: (delta: number) => void;
  readonly tone: TokenKind;
}) {
  return (
    <div className={`tl-popover-row tok-row-${tone}`}>
      <span>{label}</span>
      <div className="tl-stepper">
        <button type="button" disabled={value <= 0} onClick={() => onChange(-1)} aria-label={`${label} -1`}>−</button>
        <b>{value}<small>{suffix}</small></b>
        <button type="button" onClick={() => onChange(1)} aria-label={`${label} +1`}>+</button>
      </div>
    </div>
  );
}
