import { describe, expect, it } from 'vitest';
import {
  EMPTY_NOTES, countMarks, cycleMark, getMark, loadDraft, mergeNotes, nextMark, notesEqual, parseNotes, saveDraft,
  serializeNotes, setMark, setText, togglePlot,
} from './notes';
import type { KeyValueStorage } from './session-store';

function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

describe('推理笔记矩阵', () => {
  it('三态循环：空 → 排除 → 存疑 → 锁定 → 空', () => {
    expect(nextMark(undefined)).toBe('excluded');
    expect(nextMark('excluded')).toBe('suspected');
    expect(nextMark('suspected')).toBe('confirmed');
    expect(nextMark('confirmed')).toBeUndefined();
    let notes = EMPTY_NOTES;
    for (let i = 0; i < 3; i += 1) notes = cycleMark(notes, 'doctor', 'brain');
    expect(getMark(notes, 'doctor', 'brain')).toBe('confirmed');
    notes = cycleMark(notes, 'doctor', 'brain');
    expect(notes.roleMarks).toEqual({});
  });

  it('清除最后一个标记时移除整行，不留空对象', () => {
    const notes = setMark(setMark(EMPTY_NOTES, 'nurse', 'killer', 'suspected'), 'nurse', 'killer', undefined);
    expect(notes.roleMarks.nurse).toBeUndefined();
  });

  it('主/支线排除切换与文本上限', () => {
    let notes = togglePlot(EMPTY_NOTES, 'main', 'murder_plan');
    notes = togglePlot(notes, 'sub', 'paranoia_virus');
    expect(notes.excludedMainPlotIds).toEqual(['murder_plan']);
    expect(togglePlot(notes, 'main', 'murder_plan').excludedMainPlotIds).toEqual([]);
    expect(setText(notes, 'x'.repeat(5000)).text).toHaveLength(4000);
  });

  it('稳定序列化与判等不受键序影响', () => {
    const a = setMark(setMark(EMPTY_NOTES, 'doctor', 'brain', 'excluded'), 'alien', 'killer', 'confirmed');
    const b = setMark(setMark(EMPTY_NOTES, 'alien', 'killer', 'confirmed'), 'doctor', 'brain', 'excluded');
    expect(serializeNotes(a)).toBe(serializeNotes(b));
    expect(notesEqual(a, b)).toBe(true);
    expect(countMarks(a)).toEqual({ excluded: 1, suspected: 0, confirmed: 1 });
  });

  it('草稿合并：标记覆盖、排除取并集、文本追加去重', () => {
    const base = { ...setMark(EMPTY_NOTES, 'doctor', 'brain', 'suspected'), excludedSubplotIds: ['threads_of_fate'] as const, text: '共享' };
    const draft = { ...setMark(EMPTY_NOTES, 'doctor', 'brain', 'confirmed'), excludedSubplotIds: ['paranoia_virus'] as const, text: '草稿' };
    const merged = mergeNotes(base, draft);
    expect(getMark(merged, 'doctor', 'brain')).toBe('confirmed');
    expect(merged.excludedSubplotIds).toEqual(['threads_of_fate', 'paranoia_virus']);
    expect(merged.text).toBe('共享\n草稿');
    expect(mergeNotes(merged, draft).text).toBe('共享\n草稿');
  });

  it('本地草稿持久化与损坏数据容错', () => {
    const storage = memoryStorage();
    const notes = setText(setMark(EMPTY_NOTES, 'nurse', 'cultist', 'excluded'), '第二天护士不安 +1');
    saveDraft(storage, 'ABC123', 'protagonist_1', notes);
    expect(notesEqual(loadDraft(storage, 'ABC123', 'protagonist_1'), notes)).toBe(true);
    expect(loadDraft(storage, 'ABC123', 'protagonist_2')).toEqual(EMPTY_NOTES);
    expect(parseNotes('{broken')).toEqual(EMPTY_NOTES);
    const dirty = parseNotes(JSON.stringify({ roleMarks: { nurse: { killer: 'maybe', brain: 'confirmed' } }, excludedMainPlotIds: [1, 'murder_plan'], text: 7 }));
    expect(dirty).toEqual({ roleMarks: { nurse: { brain: 'confirmed' } }, excludedMainPlotIds: ['murder_plan'], excludedSubplotIds: [], text: '' });
  });
});
