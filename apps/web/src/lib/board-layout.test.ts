import { describe, expect, it } from 'vitest';
import { TIER_MAX_WIDTH, fitTiles, tileHeight, tileTier } from './board-layout';

// 1440×900 下单个地点格人物区约 505×280，1280×800 下约 440×240
const roomy = { width: 505, height: 280 };
const tight = { width: 440, height: 240 };

describe('地点格人物卡尺寸求解', () => {
  it('按格内人数分档', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9].map(tileTier)).toEqual(['d-xl', 'd-xl', 'd-lg', 'd-lg', 'd-md', 'd-md', 'd-sm', 'd-sm', 'd-xs']);
  });

  it('1–2 人时大幅放大，并被格子高度封顶', () => {
    const fit = fitTiles(2, roomy);
    expect(fit.width).toBeGreaterThanOrEqual(150);
    expect(fit.width).toBeLessThanOrEqual(TIER_MAX_WIDTH['d-xl']);
    expect(tileHeight(fit.width)).toBeLessThanOrEqual(roomy.height);
    expect(fitTiles(1, tight).width).toBeGreaterThanOrEqual(135);
  });

  it('3–4 人不超过档位上限且整行放得下', () => {
    const fit = fitTiles(4, roomy);
    expect(fit.width).toBeLessThanOrEqual(TIER_MAX_WIDTH['d-lg']);
    expect(fit.columns * fit.width + (fit.columns - 1) * fit.gap).toBeLessThanOrEqual(roomy.width);
  });

  it('极端拥挤时自动换成多排，宽高都不溢出', () => {
    for (const count of [5, 6, 7, 9, 12]) {
      for (const box of [roomy, tight]) {
        const fit = fitTiles(count, box);
        expect(fit.rows * fit.columns).toBeGreaterThanOrEqual(count);
        expect(fit.columns * fit.width + (fit.columns - 1) * fit.gap).toBeLessThanOrEqual(box.width + 0.5);
        expect(fit.rows * tileHeight(fit.width) + (fit.rows - 1) * fit.gap).toBeLessThanOrEqual(box.height + 0.5);
      }
    }
    expect(fitTiles(8, roomy).rows).toBe(2);
  });

  it('尚未测量到尺寸时退回档位上限', () => {
    expect(fitTiles(3, { width: 0, height: 0 }).width).toBe(TIER_MAX_WIDTH['d-lg']);
  });
});
