import type { LocationId } from './ids.js';

/** 地点在 2×2 棋盘中的网格坐标（左上医院、右上神社、左下都市、右下学校） */
export interface GridCoord {
  readonly col: 0 | 1;
  readonly row: 0 | 1;
}

export interface LocationMeta {
  readonly id: LocationId;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly coord: GridCoord;
}

/** 经原版 44 页规则书 p.4 核定的 2×2 拓扑常量 */
export const LOCATIONS: readonly LocationMeta[] = [
  { id: 'hospital', nameZh: '医院', nameEn: 'Hospital', coord: { col: 0, row: 0 } },
  { id: 'shrine', nameZh: '神社', nameEn: 'Shrine', coord: { col: 1, row: 0 } },
  { id: 'city', nameZh: '都市', nameEn: 'City', coord: { col: 0, row: 1 } },
  { id: 'school', nameZh: '学校', nameEn: 'School', coord: { col: 1, row: 1 } },
] as const;

/** 按地点 ID 快速索引的拓扑表 */
export const LOCATION_BY_ID: Readonly<Record<LocationId, LocationMeta>> = {
  hospital: { id: 'hospital', nameZh: '医院', nameEn: 'Hospital', coord: { col: 0, row: 0 } },
  shrine: { id: 'shrine', nameZh: '神社', nameEn: 'Shrine', coord: { col: 1, row: 0 } },
  city: { id: 'city', nameZh: '都市', nameEn: 'City', coord: { col: 0, row: 1 } },
  school: { id: 'school', nameZh: '学校', nameEn: 'School', coord: { col: 1, row: 1 } },
} as const;

const COORD_TO_LOCATION: readonly (readonly [LocationId, LocationId])[] = [
  ['hospital', 'shrine'],
  ['city', 'school'],
] as const;

/** 2×2 棋盘移动方向类别 */
export const MOVE_DIRECTIONS = ['horizontal', 'vertical', 'diagonal'] as const;
export type MoveDirection = (typeof MOVE_DIRECTIONS)[number];

/** 模 2 位移向量（H=(1,0), V=(0,1), D=(1,1)） */
export interface MoveVector {
  readonly dCol: 0 | 1;
  readonly dRow: 0 | 1;
}

/** 单次角色移动合成与禁入区校验结果 */
export interface MoveResolution {
  readonly destination: LocationId;
  readonly targetBeforeForbiddenCheck: LocationId;
  readonly netVector: MoveVector;
  readonly moved: boolean;
  readonly blockedByForbidden: boolean;
}

const DIRECTION_VECTORS: Readonly<Record<MoveDirection, MoveVector>> = {
  horizontal: { dCol: 1, dRow: 0 },
  vertical: { dCol: 0, dRow: 1 },
  diagonal: { dCol: 1, dRow: 1 },
} as const;

/** 查询地点在 2×2 棋盘中的坐标 */
export function getLocationCoord(id: LocationId): GridCoord {
  return LOCATION_BY_ID[id].coord;
}

/** 根据 2×2 坐标反查地点 ID */
export function getLocationAtCoord(col: 0 | 1, row: 0 | 1): LocationId {
  const rowEntries = COORD_TO_LOCATION[row];
  if (rowEntries === undefined) {
    throw new RangeError(`无效的棋盘行坐标: ${String(row)}`);
  }
  return rowEntries[col];
}

/**
 * 2×2 移动合成代数与禁入区判定（严格落实 DESIGN.md R-05）：
 * 1. 先按方向类去重（同向幂等：{H, H} → {H}）；
 * 2. 将去重后的方向映射为模 2 向量（H=(1,0), V=(0,1), D=(1,1)）并按位 XOR 合成；
 *    - {H, V} → D
 *    - {D, H} → V
 *    - {D, V} → H
 *    - {H, V, D} → (0, 0) 原地不动
 * 3. 若合成后存在位移且目标地点位于 forbiddenLocations 中，整次移动取消，角色原地不动。
 */
export function resolveMoveDestination(
  from: LocationId,
  directions: readonly MoveDirection[],
  forbiddenLocations: readonly LocationId[] = [],
): MoveResolution {
  const uniqueDirections = new Set<MoveDirection>(directions);
  let dCol = 0;
  let dRow = 0;

  for (const direction of uniqueDirections) {
    const vector = DIRECTION_VECTORS[direction];
    dCol ^= vector.dCol;
    dRow ^= vector.dRow;
  }

  const netVector: MoveVector = {
    dCol: dCol as 0 | 1,
    dRow: dRow as 0 | 1,
  };

  if (netVector.dCol === 0 && netVector.dRow === 0) {
    return {
      destination: from,
      targetBeforeForbiddenCheck: from,
      netVector,
      moved: false,
      blockedByForbidden: false,
    };
  }

  const startCoord = getLocationCoord(from);
  const targetCol = (startCoord.col ^ netVector.dCol) as 0 | 1;
  const targetRow = (startCoord.row ^ netVector.dRow) as 0 | 1;
  const targetBeforeForbiddenCheck = getLocationAtCoord(targetCol, targetRow);

  if (forbiddenLocations.includes(targetBeforeForbiddenCheck)) {
    return {
      destination: from,
      targetBeforeForbiddenCheck,
      netVector,
      moved: false,
      blockedByForbidden: true,
    };
  }

  return {
    destination: targetBeforeForbiddenCheck,
    targetBeforeForbiddenCheck,
    netVector,
    moved: true,
    blockedByForbidden: false,
  };
}
