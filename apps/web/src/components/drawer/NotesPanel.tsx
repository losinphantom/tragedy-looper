import { useEffect, useRef, useState } from 'react';
import type { RoleMark, SharedNotes } from '@tragedy-looper/protocol';
import type { CharacterId, PlotId, RoleId } from '@tragedy-looper/shared';
import { characterImage, characterName, plotDef, plotName, roleName, tragedySet } from '../../lib/catalog';
import { ROLE_SHORT } from '../../lib/labels';
import {
  EMPTY_NOTES, cycleMark, getMark, loadDraft, mergeNotes, notesEqual, saveDraft, setText, togglePlot,
} from '../../lib/notes';
import { browserStorage } from '../../lib/session-store';
import { useTable } from '../table/table-context';

const MARK_GLYPH: Record<RoleMark, string> = { excluded: '✕', suspected: '?', confirmed: '●' };
const MARK_TEXT: Record<RoleMark, string> = { excluded: '排除', suspected: '存疑', confirmed: '锁定' };

export function NotesPanel() {
  const { view, room, sharedNotes, client } = useTable();
  const storage = browserStorage();
  const allowed = room.tableTalkAllowed;
  const [mode, setMode] = useState<'shared' | 'draft'>(allowed ? 'shared' : 'draft');
  const [draft, setDraft] = useState<SharedNotes>(() => loadDraft(storage, room.roomId, view.viewerSeat));
  const [shared, setShared] = useState<SharedNotes>(sharedNotes ?? EMPTY_NOTES);
  const pendingSend = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastSent = useRef<SharedNotes | undefined>(undefined);

  // 表台交流开关切换时自动切换默认视图
  useEffect(() => setMode(allowed ? 'shared' : 'draft'), [allowed]);

  // 接收队友更新：本地无待发送修改时直接采用服务端版本
  useEffect(() => {
    if (!sharedNotes) return;
    if (pendingSend.current) return;
    setShared(sharedNotes);
  }, [sharedNotes]);

  useEffect(() => () => clearTimeout(pendingSend.current), []);

  const updateShared = (next: SharedNotes) => {
    if (!allowed) return;
    setShared(next);
    clearTimeout(pendingSend.current);
    pendingSend.current = setTimeout(() => {
      pendingSend.current = undefined;
      if (lastSent.current && notesEqual(lastSent.current, next)) return;
      lastSent.current = next;
      client.updateSharedNotes(next);
    }, 450);
  };

  const updateDraft = (next: SharedNotes) => {
    setDraft(next);
    saveDraft(storage, room.roomId, view.viewerSeat, next);
  };

  const editable = mode === 'draft' || allowed;
  const notes = mode === 'shared' ? shared : draft;
  const onChange = mode === 'shared' ? updateShared : updateDraft;

  const set = tragedySet(view.publicScript.tragedySetId);
  const roles = set?.roleIds ?? [];
  const cast = view.publicScript.castCharacterIds;
  const revealedRoles = view.loopState.revealedRoles as Partial<Record<CharacterId, RoleId>>;
  const revealedSubplots = view.loopState.revealedSubplots;

  return (
    <div className="tl-notes">
      <div className={`tl-notes-status ${allowed ? 'is-open' : 'is-locked'}`}>
        {allowed
          ? <span>● 表台交流开放 · 共享笔记与队友实时同步</span>
          : <span>🔒 表台交流锁定（仅限轮回间隙）· 共享笔记只读，修改写入本地草稿</span>}
      </div>
      <div className="tl-seg">
        <button type="button" className={mode === 'shared' ? 'is-active' : ''} onClick={() => setMode('shared')}>共享笔记{allowed ? '' : '（只读）'}</button>
        <button type="button" className={mode === 'draft' ? 'is-active' : ''} onClick={() => setMode('draft')}>本地草稿</button>
        {allowed && mode === 'shared' && (
          <button type="button" className="tl-seg-action" onClick={() => updateShared(mergeNotes(shared, draft))} title="将本地草稿的标记、排除项与文本合并进共享笔记">合并草稿</button>
        )}
      </div>

      <div className="tl-matrix-wrap">
        <table className={`tl-matrix ${editable ? '' : 'is-readonly'}`}>
          <thead>
            <tr>
              <th className="tl-matrix-corner">角色 \ 身份</th>
              {roles.map((rid) => <th key={rid} title={roleName(rid)}><span>{ROLE_SHORT[rid]}</span></th>)}
            </tr>
          </thead>
          <tbody>
            {cast.map((cid) => {
              const state = view.dayState.characters[cid];
              return (
                <tr key={cid} className={state && !state.alive ? 'is-dead' : ''}>
                  <th>
                    <img src={characterImage(cid)} alt="" />
                    <span>{characterName(cid)}</span>
                  </th>
                  {roles.map((rid) => {
                    const mark = getMark(notes, cid, rid);
                    const isRevealed = revealedRoles[cid] === rid;
                    return (
                      <td key={rid}>
                        <button
                          type="button"
                          className={`tl-cell ${mark ? `is-${mark}` : ''} ${isRevealed ? 'is-revealed' : ''}`}
                          disabled={!editable}
                          title={`${characterName(cid)} × ${roleName(rid)}${mark ? `：${MARK_TEXT[mark]}` : ''}${isRevealed ? '（已公开）' : ''}`}
                          onClick={() => onChange(cycleMark(notes, cid, rid))}
                        >
                          {isRevealed && !mark ? '◎' : mark ? MARK_GLYPH[mark] : ''}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="tl-legend-row">
        <span><i className="tl-cell is-excluded">✕</i>排除</span>
        <span><i className="tl-cell is-suspected">?</i>存疑</span>
        <span><i className="tl-cell is-confirmed">●</i>锁定</span>
        <span><i className="tl-cell is-revealed">◎</i>已公开</span>
      </div>

      {set && (
        <div className="tl-plot-pickers">
          <PlotRow label="主线" ids={set.mainPlotIds} excluded={notes.excludedMainPlotIds} revealed={[]} editable={editable} onToggle={(id) => onChange(togglePlot(notes, 'main', id))} />
          <PlotRow label={`支线（${set.subplotCount} 条）`} ids={set.subplotIds} excluded={notes.excludedSubplotIds} revealed={revealedSubplots} editable={editable} onToggle={(id) => onChange(togglePlot(notes, 'sub', id))} />
        </div>
      )}

      <textarea
        className="tl-notes-text"
        value={notes.text}
        disabled={!editable}
        maxLength={4000}
        placeholder={editable ? '自由笔记：事件、可疑的移动、第几天谁的不安涨了…' : '共享笔记暂为只读'}
        onChange={(event) => onChange(setText(notes, event.target.value))}
      />
    </div>
  );
}

function PlotRow({ label, ids, excluded, revealed, editable, onToggle }: {
  readonly label: string;
  readonly ids: readonly PlotId[];
  readonly excluded: readonly PlotId[];
  readonly revealed: readonly PlotId[];
  readonly editable: boolean;
  readonly onToggle: (id: PlotId) => void;
}) {
  return (
    <div className="tl-plot-row">
      <span className="tl-option-label">{label}</span>
      <div className="tl-chip-row">
        {ids.map((id) => {
          const isRevealed = revealed.includes(id);
          return (
            <button
              key={id}
              type="button"
              disabled={!editable}
              className={`tl-plot-chip ${excluded.includes(id) ? 'is-excluded' : ''} ${isRevealed ? 'is-revealed' : ''}`}
              title={plotDef(id)?.rules.map((rule) => rule.descriptionZh).join('\n')}
              onClick={() => onToggle(id)}
            >
              {plotName(id)}{isRevealed ? ' ◎' : ''}
            </button>
          );
        })}
      </div>
    </div>
  );
}
