import { describe, expect, it } from 'vitest';
import { isMoveKind, moveDirectionOf, previewMove } from './move-preview';

describe('2×2 移动落点预览（R-05）', () => {
  it('横向移动：医院 → 神社', () => {
    const preview = previewMove({ from: 'hospital', cardKind: 'move_horizontal', forbiddenLocations: [] });
    expect(preview).toMatchObject({ target: 'shrine', destination: 'shrine', moved: true, blockedByForbidden: false, combined: false });
  });

  it('纵向与斜向：学校 ↕ 神社、学校 × 医院', () => {
    expect(previewMove({ from: 'school', cardKind: 'move_vertical', forbiddenLocations: [] })?.target).toBe('shrine');
    expect(previewMove({ from: 'school', cardKind: 'move_diagonal', forbiddenLocations: [] })?.target).toBe('hospital');
  });

  it('落点命中禁入区：整次移动取消并标红', () => {
    const preview = previewMove({ from: 'hospital', cardKind: 'move_vertical', forbiddenLocations: ['shrine', 'city', 'school'] });
    expect(preview).toMatchObject({ target: 'city', destination: 'hospital', moved: false, blockedByForbidden: true });
  });

  it('医生解禁后禁入区失效', () => {
    const preview = previewMove({
      from: 'hospital', cardKind: 'move_vertical', forbiddenLocations: ['shrine', 'city', 'school'], forbiddenRevoked: true,
    });
    expect(preview).toMatchObject({ destination: 'city', moved: true, blockedByForbidden: false });
  });

  it('与已知移动牌合成：横 + 纵 = 斜；同向幂等', () => {
    const combined = previewMove({ from: 'hospital', cardKind: 'move_horizontal', knownKinds: ['move_vertical'], forbiddenLocations: [] });
    expect(combined).toMatchObject({ target: 'school', combined: true });
    const idempotent = previewMove({ from: 'hospital', cardKind: 'move_horizontal', knownKinds: ['move_horizontal'], forbiddenLocations: [] });
    expect(idempotent?.target).toBe('shrine');
  });

  it('三向齐聚原地不动，已知移动禁止则取消', () => {
    const still = previewMove({ from: 'city', cardKind: 'move_horizontal', knownKinds: ['move_vertical', 'move_diagonal'], forbiddenLocations: [] });
    expect(still).toMatchObject({ target: 'city', moved: false });
    const forbid = previewMove({ from: 'city', cardKind: 'move_horizontal', knownKinds: ['forbid_movement'], forbiddenLocations: [] });
    expect(forbid).toMatchObject({ target: 'school', destination: 'city', moved: false, cancelledByForbid: true });
  });

  it('非移动牌不产生预览', () => {
    expect(previewMove({ from: 'city', cardKind: 'paranoia_plus_1', forbiddenLocations: [] })).toBeUndefined();
    expect(isMoveKind('goodwill_plus_1')).toBe(false);
    expect(moveDirectionOf('move_diagonal')).toBe('diagonal');
  });
});
