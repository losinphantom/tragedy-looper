import type { RoleMark } from '@tragedy-looper/protocol';
import type { CharacterId, PlotId, RoleId } from '@tragedy-looper/shared';
import { characterImage, characterName, plotDef, plotName, roleDef, roleName, tragedySet } from '../../lib/catalog';
import { ROLE_SHORT } from '../../lib/labels';
import { cycleMark, getMark, setText } from '../../lib/notes';
import { PlotDetails, RoleDetails } from '../rules/rule-parts';
import { useTable } from '../table/table-context';
import { HoverTip } from '../ui/HoverTip';

const MARK_GLYPH: Record<RoleMark, string> = { excluded: '✕', suspected: '?', confirmed: '●' };
const MARK_TEXT: Record<RoleMark, string> = { excluded: '排除', suspected: '存疑', confirmed: '锁定' };

export function NotesPanel() {
  const { view, notes: ctl, openRuleSheet } = useTable();
  const { allowed, mode, setMode, editable, notes } = ctl;
  const onChange = ctl.change;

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
          <button type="button" className="tl-seg-action" onClick={ctl.mergeDraft} title="将本地草稿的标记、排除项与文本合并进共享笔记">合并草稿</button>
        )}
      </div>

      <div className="tl-matrix-wrap">
        <table className={`tl-matrix ${editable ? '' : 'is-readonly'}`}>
          <thead>
            <tr>
              <th className="tl-matrix-corner">角色 \ 身份</th>
              {roles.map((rid) => (
                <th key={rid}>
                  <HoverTip content={() => <RoleTip roleId={rid} />}>
                    <button
                      type="button"
                      className="tl-matrix-role"
                      aria-label={`${roleName(rid)}：查看规则表`}
                      onClick={() => openRuleSheet({ section: 'roles', focus: { kind: 'role', id: rid } })}
                    >
                      {ROLE_SHORT[rid]}
                    </button>
                  </HoverTip>
                </th>
              ))}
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
          <PlotRow label="主线" ids={set.mainPlotIds} excluded={notes.excludedMainPlotIds} revealed={[]} editable={editable} onToggle={(id) => ctl.togglePlot('main', id)} />
          <PlotRow label={`支线（${set.subplotCount} 条）`} ids={set.subplotIds} excluded={notes.excludedSubplotIds} revealed={revealedSubplots} editable={editable} onToggle={(id) => ctl.togglePlot('sub', id)} />
          <button type="button" className="tl-link-btn" onClick={() => openRuleSheet({ section: 'plots' })}>📜 对照剧集规则表（R）</button>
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

function RoleTip({ roleId }: { readonly roleId: RoleId }) {
  const role = roleDef(roleId);
  if (!role) return <span>{roleName(roleId)}</span>;
  return (
    <div className="tl-tip-rule">
      <strong>{role.nameZh}<small>{role.nameEn}</small></strong>
      <RoleDetails role={role} />
      <span className="tl-tip-hint">点击列头在规则表中定位</span>
    </div>
  );
}

function PlotTip({ plotId }: { readonly plotId: PlotId }) {
  const plot = plotDef(plotId);
  if (!plot) return <span>{plotName(plotId)}</span>;
  return (
    <div className="tl-tip-rule">
      <strong>{plot.nameZh}<small>{plot.nameEn}</small></strong>
      <PlotDetails plot={plot} />
      <span className="tl-tip-hint">点击切换排除</span>
    </div>
  );
}
