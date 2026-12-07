import { describe, expect, it } from 'vitest';
import {
  ASSET_MANIFEST,
  getActionCardsByDeck,
  getAssetsByCategory,
  getCardBackByDeck,
  getLocationBoardAsset,
} from './index.js';

describe('基础盒静态素材清单校验', () => {
  it('包含完整 18 名基础角色、34 张行动卡、4 张卡背、6 张版图与 12 枚唯一 Token', () => {
    expect(ASSET_MANIFEST.stats.totalAssets).toBe(74);
    expect(getAssetsByCategory('character')).toHaveLength(18);
    expect(getAssetsByCategory('action_card')).toHaveLength(34);
    expect(getAssetsByCategory('card_back')).toHaveLength(4);
    expect(getAssetsByCategory('board')).toHaveLength(6);
    expect(getAssetsByCategory('token')).toHaveLength(12);
  });

  it('行动牌张数严格符合原书 p.7-11（剧作家 10 张，3 副主角牌组各 8 张）且四象限版图齐备', () => {
    expect(getActionCardsByDeck('mastermind')).toHaveLength(10);
    expect(getActionCardsByDeck('deck_0')).toHaveLength(8);
    expect(getActionCardsByDeck('deck_1')).toHaveLength(8);
    expect(getActionCardsByDeck('deck_2')).toHaveLength(8);

    expect(getCardBackByDeck('mastermind')?.publicPath).toBe('/assets/backs/mastermind.webp');
    expect(getCardBackByDeck('deck_0')?.publicPath).toBe('/assets/backs/deck_0_blue.webp');
    expect(getCardBackByDeck('deck_1')?.publicPath).toBe('/assets/backs/deck_1_orange.webp');
    expect(getCardBackByDeck('deck_2')?.publicPath).toBe('/assets/backs/deck_2_green.webp');

    expect(getLocationBoardAsset('hospital')?.publicPath).toBe('/assets/board/hospital.webp');
    expect(getLocationBoardAsset('shrine')?.publicPath).toBe('/assets/board/shrine.webp');
    expect(getLocationBoardAsset('city')?.publicPath).toBe('/assets/board/city.webp');
    expect(getLocationBoardAsset('school')?.publicPath).toBe('/assets/board/school.webp');
  });
});
