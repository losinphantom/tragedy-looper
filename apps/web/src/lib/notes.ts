/**
 * 跨轮回推理笔记矩阵纯逻辑：三态标记循环、主/支线排除、整份替换序列化与本地草稿持久化。
 */
import type { RoleMark, SharedNotes } from '@tragedy-looper/protocol';
import type { CharacterId, PlotId, RoleId } from '@tragedy-looper/shared';
import type { KeyValueStorage } from './session-store';

export const EMPTY_NOTES: SharedNotes = Object.freeze({
  roleMarks: {},
  excludedMainPlotIds: [],
  excludedSubplotIds: [],
  text: '',
});

export const NOTES_TEXT_LIMIT = 4000;

/** 点击循环：空 → 排除 → 存疑 → 锁定 → 空 */
export function nextMark(current: RoleMark | undefined): RoleMark | undefined {
  switch (current) {
    case undefined: return 'excluded';
    case 'excluded': return 'suspected';
    case 'suspected': return 'confirmed';
    case 'confirmed': return undefined;
  }
}

export function getMark(notes: SharedNotes, characterId: CharacterId, roleId: RoleId): RoleMark | undefined {
  return notes.roleMarks[characterId]?.[roleId];
}

export function setMark(
  notes: SharedNotes, characterId: CharacterId, roleId: RoleId, mark: RoleMark | undefined,
): SharedNotes {
  const row: Partial<Record<RoleId, RoleMark>> = { ...(notes.roleMarks[characterId] ?? {}) };
  if (mark === undefined) delete row[roleId];
  else row[roleId] = mark;
  const roleMarks: Partial<Record<CharacterId, Partial<Record<RoleId, RoleMark>>>> = { ...notes.roleMarks };
  if (Object.keys(row).length === 0) delete roleMarks[characterId];
  else roleMarks[characterId] = row;
  return { ...notes, roleMarks };
}

export function cycleMark(notes: SharedNotes, characterId: CharacterId, roleId: RoleId): SharedNotes {
  return setMark(notes, characterId, roleId, nextMark(getMark(notes, characterId, roleId)));
}

export function togglePlot(notes: SharedNotes, kind: 'main' | 'sub', plotId: PlotId): SharedNotes {
  const key = kind === 'main' ? 'excludedMainPlotIds' : 'excludedSubplotIds';
  const list = notes[key];
  const next = list.includes(plotId) ? list.filter((id) => id !== plotId) : [...list, plotId];
  return { ...notes, [key]: next };
}

export function setText(notes: SharedNotes, text: string): SharedNotes {
  return { ...notes, text: text.slice(0, NOTES_TEXT_LIMIT) };
}

/** 稳定序列化，用于判等与去抖去重 */
export function serializeNotes(notes: SharedNotes): string {
  const roleMarks = Object.fromEntries(
    Object.entries(notes.roleMarks)
      .filter(([, row]) => row && Object.keys(row).length > 0)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([cid, row]) => [cid, Object.fromEntries(Object.entries(row ?? {}).sort(([a], [b]) => a.localeCompare(b)))]),
  );
  return JSON.stringify({
    roleMarks,
    excludedMainPlotIds: [...notes.excludedMainPlotIds].sort(),
    excludedSubplotIds: [...notes.excludedSubplotIds].sort(),
    text: notes.text,
  });
}

export function notesEqual(a: SharedNotes, b: SharedNotes): boolean {
  return serializeNotes(a) === serializeNotes(b);
}

/** 草稿合并入共享笔记：草稿中的非空标记覆盖共享，排除项取并集，文本追加 */
export function mergeNotes(base: SharedNotes, draft: SharedNotes): SharedNotes {
  let merged = base;
  for (const [cid, row] of Object.entries(draft.roleMarks)) {
    for (const [rid, mark] of Object.entries(row ?? {})) {
      merged = setMark(merged, cid as CharacterId, rid as RoleId, mark);
    }
  }
  const union = (a: readonly PlotId[], b: readonly PlotId[]) => [...new Set([...a, ...b])];
  const text = draft.text.trim() && !base.text.includes(draft.text.trim())
    ? [base.text, draft.text].filter(Boolean).join('\n')
    : base.text;
  return {
    ...merged,
    excludedMainPlotIds: union(base.excludedMainPlotIds, draft.excludedMainPlotIds),
    excludedSubplotIds: union(base.excludedSubplotIds, draft.excludedSubplotIds),
    text: text.slice(0, NOTES_TEXT_LIMIT),
  };
}

/** 统计矩阵标记数，用于页签角标 */
export function countMarks(notes: SharedNotes): Record<RoleMark, number> {
  const counts: Record<RoleMark, number> = { excluded: 0, suspected: 0, confirmed: 0 };
  for (const row of Object.values(notes.roleMarks)) {
    for (const mark of Object.values(row ?? {})) {
      if (mark) counts[mark] += 1;
    }
  }
  return counts;
}

const draftKey = (roomId: string, seat: string) => `tl.notes.${roomId}.${seat}`;

const MARKS = new Set(['excluded', 'suspected', 'confirmed']);

/** 宽松解析本地草稿，任何损坏字段都回退为空，避免脏数据阻断牌桌 */
export function parseNotes(raw: string | null): SharedNotes {
  if (!raw) return EMPTY_NOTES;
  try {
    const value = JSON.parse(raw) as Partial<SharedNotes>;
    const roleMarks: Record<string, Record<string, RoleMark>> = {};
    if (value.roleMarks && typeof value.roleMarks === 'object') {
      for (const [cid, row] of Object.entries(value.roleMarks)) {
        if (!row || typeof row !== 'object') continue;
        const clean = Object.fromEntries(
          Object.entries(row).filter(([, mark]) => typeof mark === 'string' && MARKS.has(mark)),
        ) as Record<string, RoleMark>;
        if (Object.keys(clean).length > 0) roleMarks[cid] = clean;
      }
    }
    const list = (input: unknown) => Array.isArray(input) ? input.filter((v): v is PlotId => typeof v === 'string') : [];
    return {
      roleMarks: roleMarks as SharedNotes['roleMarks'],
      excludedMainPlotIds: list(value.excludedMainPlotIds),
      excludedSubplotIds: list(value.excludedSubplotIds),
      text: typeof value.text === 'string' ? value.text.slice(0, NOTES_TEXT_LIMIT) : '',
    };
  } catch {
    return EMPTY_NOTES;
  }
}

export function loadDraft(storage: KeyValueStorage | undefined, roomId: string, seat: string): SharedNotes {
  try {
    return parseNotes(storage?.getItem(draftKey(roomId, seat)) ?? null);
  } catch {
    return EMPTY_NOTES;
  }
}

export function saveDraft(storage: KeyValueStorage | undefined, roomId: string, seat: string, notes: SharedNotes): void {
  try {
    storage?.setItem(draftKey(roomId, seat), serializeNotes(notes));
  } catch {
    // 隐私模式或配额已满时静默降级为内存草稿
  }
}
