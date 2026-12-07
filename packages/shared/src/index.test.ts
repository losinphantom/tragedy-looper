import { describe, expect, it } from 'vitest';
import {
  ACTION_CARD_IDS,
  CHARACTER_IDS,
  INCIDENT_IDS,
  LOCATION_BY_ID,
  LOCATION_IDS,
  LOCATIONS,
  PLOT_IDS,
  PROTAGONIST_DECK_IDS,
  ROLE_IDS,
  SCRIPT_IDS,
  TRAGEDY_SET_IDS,
  buildInitialDeckOwnership,
  getActiveProtagonistSeats,
  getLocationAtCoord,
  getLocationCoord,
  getNextLeaderSeat,
  isActionCardId,
  isCharacterId,
  isIncidentId,
  isLocationId,
  isPlotId,
  isRoleId,
  isScriptId,
  isTragedySetId,
  resolveMoveDestination,
  transferDeckOwnershipOnLeaderSwitch,
} from './index.js';

describe('packages/shared 规范 ID 与类型守卫', () => {
  it('核心 ID 常量数量与去重完整性符合基础盒契约', () => {
    expect(LOCATION_IDS).toHaveLength(4);
    expect(CHARACTER_IDS).toHaveLength(18);
    expect(ACTION_CARD_IDS).toHaveLength(34);
    expect(TRAGEDY_SET_IDS).toHaveLength(2);
    expect(PLOT_IDS).toHaveLength(16);
    expect(ROLE_IDS).toHaveLength(14);
    expect(INCIDENT_IDS).toHaveLength(9);
    expect(SCRIPT_IDS).toHaveLength(10);

    expect(new Set(CHARACTER_IDS).size).toBe(18);
    expect(new Set(ACTION_CARD_IDS).size).toBe(34);
    expect(new Set(PLOT_IDS).size).toBe(16);
    expect(new Set(ROLE_IDS).size).toBe(14);
    expect(new Set(INCIDENT_IDS).size).toBe(9);
    expect(new Set(SCRIPT_IDS).size).toBe(10);
  });

  it('各类型守卫准确放行合法 ID 并拦截非法值', () => {
    expect(isLocationId('hospital')).toBe(true);
    expect(isLocationId('park')).toBe(false);

    expect(isCharacterId('mystery_boy')).toBe(true);
    expect(isCharacterId('boyStudent')).toBe(false);

    expect(isActionCardId('mm_paranoia_plus_1_a')).toBe(true);
    expect(isActionCardId('deck2_forbid_movement')).toBe(true);
    expect(isActionCardId('deck3_goodwill_plus_1')).toBe(false);

    expect(isTragedySetId('first_steps')).toBe(true);
    expect(isTragedySetId('midnight_circle')).toBe(false);

    expect(isPlotId('paranoia_virus')).toBe(true);
    expect(isPlotId('paranoiaVirus')).toBe(false);

    expect(isRoleId('time_traveler')).toBe(true);
    expect(isRoleId('keyPerson')).toBe(false);

    expect(isIncidentId('butterfly_effect')).toBe(true);
    expect(isIncidentId('foulEvil')).toBe(false);

    expect(isScriptId('script_08_those_with_antibodies')).toBe(true);
    expect(isScriptId('script_11_custom')).toBe(false);
  });
});

describe('packages/shared 2×2 拓扑与 R-05 移动合成代数', () => {
  it('四地点坐标与互查函数一致（左上医院、右上神社、左下都市、右下学校）', () => {
    expect(LOCATIONS).toHaveLength(4);
    expect(LOCATION_BY_ID.hospital.coord).toEqual({ col: 0, row: 0 });
    expect(LOCATION_BY_ID.shrine.coord).toEqual({ col: 1, row: 0 });
    expect(LOCATION_BY_ID.city.coord).toEqual({ col: 0, row: 1 });
    expect(LOCATION_BY_ID.school.coord).toEqual({ col: 1, row: 1 });

    for (const loc of LOCATIONS) {
      const coord = getLocationCoord(loc.id);
      expect(getLocationAtCoord(coord.col, coord.row)).toBe(loc.id);
    }
  });

  it('单方向与同向幂等：{H, H} → H、{V, V} → V、{D, D} → D', () => {
    expect(resolveMoveDestination('hospital', ['horizontal'])).toEqual({
      destination: 'shrine',
      targetBeforeForbiddenCheck: 'shrine',
      netVector: { dCol: 1, dRow: 0 },
      moved: true,
      blockedByForbidden: false,
    });
    expect(resolveMoveDestination('hospital', ['horizontal', 'horizontal'])).toEqual({
      destination: 'shrine',
      targetBeforeForbiddenCheck: 'shrine',
      netVector: { dCol: 1, dRow: 0 },
      moved: true,
      blockedByForbidden: false,
    });
    expect(resolveMoveDestination('shrine', ['vertical', 'vertical'])).toEqual({
      destination: 'school',
      targetBeforeForbiddenCheck: 'school',
      netVector: { dCol: 0, dRow: 1 },
      moved: true,
      blockedByForbidden: false,
    });
    expect(resolveMoveDestination('city', ['diagonal', 'diagonal'])).toEqual({
      destination: 'shrine',
      targetBeforeForbiddenCheck: 'shrine',
      netVector: { dCol: 1, dRow: 1 },
      moved: true,
      blockedByForbidden: false,
    });
  });

  it('正交与三向合成：{H, V} → D、{D, H} → V、{D, V} → H、{H, V, D} → 原地', () => {
    expect(resolveMoveDestination('hospital', ['horizontal', 'vertical'])).toEqual({
      destination: 'school',
      targetBeforeForbiddenCheck: 'school',
      netVector: { dCol: 1, dRow: 1 },
      moved: true,
      blockedByForbidden: false,
    });
    expect(resolveMoveDestination('hospital', ['diagonal', 'horizontal'])).toEqual({
      destination: 'city',
      targetBeforeForbiddenCheck: 'city',
      netVector: { dCol: 0, dRow: 1 },
      moved: true,
      blockedByForbidden: false,
    });
    expect(resolveMoveDestination('hospital', ['diagonal', 'vertical'])).toEqual({
      destination: 'shrine',
      targetBeforeForbiddenCheck: 'shrine',
      netVector: { dCol: 1, dRow: 0 },
      moved: true,
      blockedByForbidden: false,
    });
    expect(
      resolveMoveDestination('school', ['horizontal', 'vertical', 'diagonal'], ['city']),
    ).toEqual({
      destination: 'school',
      targetBeforeForbiddenCheck: 'school',
      netVector: { dCol: 0, dRow: 0 },
      moved: false,
      blockedByForbidden: false,
    });
    expect(resolveMoveDestination('city', [])).toEqual({
      destination: 'city',
      targetBeforeForbiddenCheck: 'city',
      netVector: { dCol: 0, dRow: 0 },
      moved: false,
      blockedByForbidden: false,
    });
  });

  it('禁入区校验按最终合成落点判定，命中禁入区则整次取消原地不动', () => {
    // 巫女从神社出发禁入都市：单独斜向试图去都市被拦截
    expect(resolveMoveDestination('shrine', ['diagonal'], ['city'])).toEqual({
      destination: 'shrine',
      targetBeforeForbiddenCheck: 'city',
      netVector: { dCol: 1, dRow: 1 },
      moved: false,
      blockedByForbidden: true,
    });

    // 巫女在神社同时吃横+纵合成斜向（目标都市），同样命中禁入区取消移动
    expect(resolveMoveDestination('shrine', ['horizontal', 'vertical'], ['city'])).toEqual({
      destination: 'shrine',
      targetBeforeForbiddenCheck: 'city',
      netVector: { dCol: 1, dRow: 1 },
      moved: false,
      blockedByForbidden: true,
    });

    // 巫女从医院出发同时吃斜向（去学校）+ 纵向（合成为横向，去神社）：虽然中间方向涉都市/医院，最终目标神社合法
    expect(resolveMoveDestination('hospital', ['diagonal', 'vertical'], ['city'])).toEqual({
      destination: 'shrine',
      targetBeforeForbiddenCheck: 'shrine',
      netVector: { dCol: 1, dRow: 0 },
      moved: true,
      blockedByForbidden: false,
    });

    // 上班族从都市横向去学校，学校为其禁入区，被拦截
    expect(resolveMoveDestination('city', ['horizontal'], ['school'])).toEqual({
      destination: 'city',
      targetBeforeForbiddenCheck: 'school',
      netVector: { dCol: 1, dRow: 0 },
      moved: false,
      blockedByForbidden: true,
    });
  });
});

describe('packages/shared 2/3/4 人座位轮转与牌组交接', () => {
  it('准确返回各人数有效主角座位与顺时针下一任领袖', () => {
    expect(getActiveProtagonistSeats(2)).toEqual(['protagonist_1']);
    expect(getActiveProtagonistSeats(3)).toEqual(['protagonist_1', 'protagonist_2']);
    expect(getActiveProtagonistSeats(4)).toEqual([
      'protagonist_1',
      'protagonist_2',
      'protagonist_3',
    ]);

    expect(getNextLeaderSeat(2, 'protagonist_1')).toBe('protagonist_1');
    expect(getNextLeaderSeat(3, 'protagonist_1')).toBe('protagonist_2');
    expect(getNextLeaderSeat(3, 'protagonist_2')).toBe('protagonist_1');
    expect(getNextLeaderSeat(4, 'protagonist_1')).toBe('protagonist_2');
    expect(getNextLeaderSeat(4, 'protagonist_2')).toBe('protagonist_3');
    expect(getNextLeaderSeat(4, 'protagonist_3')).toBe('protagonist_1');

    expect(() => getNextLeaderSeat(2, 'protagonist_2')).toThrow(RangeError);
    expect(() => getNextLeaderSeat(3, 'protagonist_3')).toThrow(RangeError);
  });

  it('2 人与 4 人局切换领袖时牌组归属不变', () => {
    const ownership2 = buildInitialDeckOwnership(2, 'protagonist_1');
    expect(
      transferDeckOwnershipOnLeaderSwitch(2, ownership2, 'protagonist_1', 'protagonist_1'),
    ).toEqual(ownership2);

    const ownership4 = buildInitialDeckOwnership(4, 'protagonist_1');
    expect(
      transferDeckOwnershipOnLeaderSwitch(4, ownership4, 'protagonist_1', 'protagonist_2'),
    ).toEqual(ownership4);
  });

  it('3 人局换领袖时同步交接 1 副牌组，保证新领袖恒控 2 副、另一主角控 1 副', () => {
    const day1 = buildInitialDeckOwnership(3, 'protagonist_1');
    expect(day1).toEqual({
      mastermind: 'mastermind',
      deck_0: 'protagonist_1',
      deck_1: 'protagonist_1',
      deck_2: 'protagonist_2',
    });

    // 指定交接 deck_1 给新领袖 protagonist_2
    const day2 = transferDeckOwnershipOnLeaderSwitch(
      3,
      day1,
      'protagonist_1',
      'protagonist_2',
      'deck_1',
    );
    expect(day2).toEqual({
      mastermind: 'mastermind',
      deck_0: 'protagonist_1',
      deck_1: 'protagonist_2',
      deck_2: 'protagonist_2',
    });

    // 未显式指定时默认移交原领袖持有的第一副牌组，交接后新领袖仍控 2 副
    const day3 = transferDeckOwnershipOnLeaderSwitch(3, day2, 'protagonist_2', 'protagonist_1');
    const p1Count = PROTAGONIST_DECK_IDS.filter((id) => day3[id] === 'protagonist_1').length;
    const p2Count = PROTAGONIST_DECK_IDS.filter((id) => day3[id] === 'protagonist_2').length;
    expect(p1Count).toBe(2);
    expect(p2Count).toBe(1);

    // 尝试移交不属于原领袖的牌组应报错
    expect(() =>
      transferDeckOwnershipOnLeaderSwitch(3, day1, 'protagonist_1', 'protagonist_2', 'deck_2'),
    ).toThrow();

    // 2 人/3 人局即便 previousLeader === nextLeader，误传无效座位也必须立即抛 RangeError
    expect(() =>
      transferDeckOwnershipOnLeaderSwitch(3, day1, 'protagonist_3', 'protagonist_3'),
    ).toThrow(RangeError);
    expect(() =>
      transferDeckOwnershipOnLeaderSwitch(3, day1, 'protagonist_1', 'protagonist_3'),
    ).toThrow(RangeError);
    expect(() =>
      transferDeckOwnershipOnLeaderSwitch(
        2,
        buildInitialDeckOwnership(2, 'protagonist_1'),
        'protagonist_2',
        'protagonist_2',
      ),
    ).toThrow(RangeError);
  });
});
