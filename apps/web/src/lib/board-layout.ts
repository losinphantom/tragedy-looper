/**
 * 地点格内人物卡尺寸求解：按格内人数分档设定期望牌宽上限，再用格子真实尺寸
 * 穷举行数求「能完整放下的最大牌宽」，保证 100vh 一屏内既饱满又绝不溢出/裁切。
 */

/** 原版角色卡 440×615 竖版比例（高 / 宽） */
export const PORTRAIT_RATIO = 615 / 440;

export type TileTier = 'd-xl' | 'd-lg' | 'd-md' | 'd-sm' | 'd-xs';

export const TIER_MAX_WIDTH: Readonly<Record<TileTier, number>> = {
  'd-xl': 190,
  'd-lg': 155,
  'd-md': 128,
  'd-sm': 104,
  'd-xs': 96,
};

export const TIER_GAP: Readonly<Record<TileTier, number>> = {
  'd-xl': 18,
  'd-lg': 14,
  'd-md': 10,
  'd-sm': 8,
  'd-xs': 6,
};

/** 卡面下方数据条高度（与 CSS `.tl-char-plate` 的 calc 保持一致） */
export const plateHeight = (tileWidth: number): number => 26 + tileWidth * 0.1;

export function tileTier(count: number): TileTier {
  if (count <= 2) return 'd-xl';
  if (count <= 4) return 'd-lg';
  if (count <= 6) return 'd-md';
  if (count <= 8) return 'd-sm';
  return 'd-xs';
}

export interface TileFit {
  readonly tier: TileTier;
  readonly width: number;
  readonly rows: number;
  readonly columns: number;
  readonly gap: number;
}

/** 卡片整体高度（竖版卡面 + 数据条） */
export const tileHeight = (tileWidth: number): number => tileWidth * PORTRAIT_RATIO + plateHeight(tileWidth);

export function fitTiles(count: number, box: { readonly width: number; readonly height: number }): TileFit {
  const tier = tileTier(count);
  const gap = TIER_GAP[tier];
  const cap = TIER_MAX_WIDTH[tier];
  if (count <= 0 || box.width <= 0 || box.height <= 0) return { tier, width: cap, rows: 1, columns: Math.max(count, 1), gap };
  let best: TileFit = { tier, width: 0, rows: 1, columns: count, gap };
  for (let rows = 1; rows <= count; rows += 1) {
    const columns = Math.ceil(count / rows);
    const byWidth = (box.width - (columns - 1) * gap) / columns;
    const rowHeight = (box.height - (rows - 1) * gap) / rows;
    const byHeight = (rowHeight - 26) / (PORTRAIT_RATIO + 0.1);
    const width = Math.floor(Math.min(cap, byWidth, byHeight));
    if (width > best.width) best = { tier, width, rows, columns, gap };
  }
  return { ...best, width: Math.max(best.width, 40) };
}
