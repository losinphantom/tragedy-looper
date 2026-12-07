import { useEffect, useMemo, useState } from 'react';
import type { CharacterId, RoleId } from '@tragedy-looper/shared';
import { characterImage, characterName, incidentName, roleName, tragedySet } from '../../lib/catalog';
import { INCIDENT_OUTCOME_LABELS, LOOP_OUTCOME_LABELS } from '../../lib/labels';
import { browserStorage } from '../../lib/session-store';
import { loadDraft } from '../../lib/notes';
import { useTable } from './table-context';

/** 轮回间隙 / 最终推理 / 终局结算三类全屏档案面板（可最小化查看棋盘） */
export function StatusOverlays() {
  const { view } = useTable();
  const status = view.loopState.status;
  const key = `${status}-${view.loopState.currentLoop}`;
  const [minimized, setMinimized] = useState<string>();
  useEffect(() => setMinimized(undefined), [key]);
  if (status === 'playing') return null;
  if (minimized === key) {
    return (
      <button type="button" className="tl-overlay-chip" onClick={() => setMinimized(undefined)}>
        {status === 'time_spiral' ? '⟲ 轮回间隙面板' : status === 'final_guess' ? '⚖ 最终推理面板' : '✦ 终局结算面板'}
      </button>
    );
  }
  const minimize = () => setMinimized(key);
  return (
    <div className="tl-overlay" role="dialog" aria-modal="true">
      <div className={`tl-overlay-card is-${status}`}>
        {status === 'time_spiral' && <TimeSpiral onMinimize={minimize} />}
        {status === 'final_guess' && <FinalGuess onMinimize={minimize} />}
        {(status === 'protagonists_win' || status === 'mastermind_win') && <Endgame onMinimize={minimize} />}
      </div>
    </div>
  );
}

function LoopHistory() {
  const { view } = useTable();
  const history = view.loopState.loopHistory;
  if (history.length === 0) return null;
  return (
    <table className="tl-history">
      <thead>
        <tr><th>轮回</th><th>结束于</th><th>结果</th><th>事件</th></tr>
      </thead>
      <tbody>
        {history.map((loop) => (
          <tr key={loop.loop} className={loop.outcome === 'protagonists_win' ? 'is-win' : 'is-loss'}>
            <td>第 {loop.loop} 轮</td>
            <td>第 {loop.endedOnDay} 天</td>
            <td>{LOOP_OUTCOME_LABELS[loop.outcome]}</td>
            <td>
              {loop.incidentRecords.length === 0 ? '—' : loop.incidentRecords.map((rec) => (
                <span key={rec.day} className={`tl-inc-pill is-${rec.outcome}`}>D{rec.day} {incidentName(rec.incidentId)} · {INCIDENT_OUTCOME_LABELS[rec.outcome]}</span>
              ))}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function TimeSpiral({ onMinimize }: { readonly onMinimize: () => void }) {
  const { view, dispatch, isMastermind } = useTable();
  const last = view.loopState.loopHistory.at(-1);
  const remaining = view.loopState.maxLoops - view.loopState.currentLoop;
  const canNext = view.legalActions.includes('start_next_loop') && remaining > 0;
  const canGuess = view.legalActions.includes('enter_final_guess');
  return (
    <>
      <div className="tl-overlay-head">
        <span className="tl-kicker">TIME SPIRAL</span>
        <h2>第 {view.loopState.currentLoop} 轮回落幕</h2>
        <p className={last?.outcome === 'protagonists_win' ? 'tl-win-text' : 'tl-loss-text'}>
          {last ? LOOP_OUTCOME_LABELS[last.outcome] : '轮回结束'} · 剩余 {remaining} 次轮回
        </p>
      </div>
      <LoopHistory />
      <p className="tl-muted">
        {view.tableTalk === 'time_spiral_only' ? '表台交流已开放：现在可以与队友共享推理笔记。' : '时间倒流，盘面将重置；已耗尽的牌与每轮限一次能力将恢复。'}
      </p>
      <div className="tl-overlay-actions">
        {canNext && (
          <button type="button" className="tl-btn tl-btn-primary" onClick={() => dispatch({ type: 'start_next_loop' })}>
            {isMastermind ? '开启下一轮回' : '回到过去 · 进入下一轮回'}
          </button>
        )}
        {canGuess && (
          <button type="button" className="tl-btn tl-btn-amber" onClick={() => { if (confirm('确定放弃剩余轮回，直接进入最终推理？')) dispatch({ type: 'enter_final_guess' }); }}>
            放弃剩余轮回 · 最终推理
          </button>
        )}
        {!canNext && !canGuess && <span className="tl-muted">等待主角团做出决定…</span>}
        <button type="button" className="tl-btn tl-btn-ghost" onClick={onMinimize}>查看棋盘</button>
      </div>
    </>
  );
}

function FinalGuess({ onMinimize }: { readonly onMinimize: () => void }) {
  const { view, dispatch, sharedNotes, room, isMastermind } = useTable();
  const cast = view.publicScript.castCharacterIds;
  const roles = tragedySet(view.publicScript.tragedySetId)?.roleIds ?? [];
  const canSubmit = view.legalActions.includes('submit_final_guess');
  const locked = { ...view.loopState.revealedRoles, ...view.loopState.finalGuessConfirmedRoles } as Record<string, RoleId>;

  // 以推理笔记中「锁定」的标记预填
  const prefill = useMemo(() => {
    const draft = loadDraft(browserStorage(), room.roomId, view.viewerSeat);
    const result: Record<string, RoleId> = {};
    for (const source of [draft, sharedNotes]) {
      if (!source) continue;
      for (const [cid, row] of Object.entries(source.roleMarks)) {
        const confirmed = Object.entries(row ?? {}).find(([, mark]) => mark === 'confirmed');
        if (confirmed) result[cid] = confirmed[0] as RoleId;
      }
    }
    return result;
  }, [room.roomId, sharedNotes, view.viewerSeat]);

  const [guesses, setGuesses] = useState<Record<string, RoleId>>(() => ({ ...prefill, ...locked }));
  const filled = cast.filter((cid) => guesses[cid] !== undefined).length;

  return (
    <>
      <div className="tl-overlay-head">
        <span className="tl-kicker">FINAL GUESS</span>
        <h2>最终推理：指认每个人的身份</h2>
        <p className="tl-muted">任何一处错误都会让剧作家赢得最终胜利。未指认的角色按「路人」提交。</p>
      </div>
      {isMastermind || !canSubmit ? (
        <div className="tl-guess-grid is-readonly">
          {cast.map((cid) => (
            <div key={cid} className="tl-guess-row">
              <img src={characterImage(cid)} alt="" />
              <strong>{characterName(cid)}</strong>
              <span>{isMastermind ? roleName((view.secretScenario?.hiddenRolesByCharacter[cid] as RoleId | undefined) ?? 'person') : locked[cid] ? roleName(locked[cid]!) : '…'}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="tl-guess-grid">
          {cast.map((cid: CharacterId) => (
            <label key={cid} className={`tl-guess-row ${locked[cid] ? 'is-locked' : ''}`}>
              <img src={characterImage(cid)} alt="" />
              <strong>{characterName(cid)}</strong>
              <select
                value={guesses[cid] ?? ''}
                disabled={locked[cid] !== undefined}
                onChange={(event) => setGuesses((current) => ({ ...current, [cid]: event.target.value as RoleId }))}
              >
                <option value="">（路人）</option>
                {roles.map((rid) => <option key={rid} value={rid}>{roleName(rid)}</option>)}
              </select>
            </label>
          ))}
        </div>
      )}
      <div className="tl-overlay-actions">
        {canSubmit && !isMastermind && (
          <button
            type="button"
            className="tl-btn tl-btn-amber"
            onClick={() => {
              if (!confirm(`已指认 ${filled} / ${cast.length} 名角色，确定提交最终推理？`)) return;
              const payload: Record<string, RoleId> = {};
              for (const cid of cast) payload[cid] = guesses[cid] ?? 'person';
              dispatch({ type: 'submit_final_guess', guesses: payload });
            }}
          >
            提交最终推理
          </button>
        )}
        {!canSubmit && <span className="tl-muted">等待主角团提交推理…</span>}
        <button type="button" className="tl-btn tl-btn-ghost" onClick={onMinimize}>查看棋盘</button>
      </div>
    </>
  );
}

function Endgame({ onMinimize }: { readonly onMinimize: () => void }) {
  const { view, client, isMastermind } = useTable();
  const win = view.loopState.status === 'protagonists_win';
  const cast = view.publicScript.castCharacterIds;
  const secret = view.secretScenario;
  return (
    <>
      <div className="tl-overlay-head">
        <span className="tl-kicker">{win ? 'TRAGEDY AVERTED' : 'TRAGEDY FULFILLED'}</span>
        <h2 className={win ? 'tl-win-text' : 'tl-loss-text'}>{win ? '主角团打破了惨剧轮回' : '剧作家完成了惨剧'}</h2>
        <p className="tl-muted">共经历 {view.loopState.loopHistory.length || view.loopState.currentLoop} 次轮回</p>
      </div>
      <LoopHistory />
      <div className="tl-reveal-grid">
        {cast.map((cid) => {
          const role = (isMastermind ? secret?.hiddenRolesByCharacter[cid] : view.loopState.revealedRoles[cid]) as RoleId | undefined;
          return (
            <div key={cid} className="tl-reveal-cell">
              <img src={characterImage(cid)} alt="" />
              <strong>{characterName(cid)}</strong>
              <span>{role ? roleName(role) : isMastermind ? '路人' : '未公开'}</span>
            </div>
          );
        })}
      </div>
      <div className="tl-overlay-actions">
        <button type="button" className="tl-btn tl-btn-ghost" onClick={onMinimize}>查看棋盘</button>
        <button type="button" className="tl-btn" onClick={() => client.leave()}>返回大厅</button>
      </div>
    </>
  );
}
