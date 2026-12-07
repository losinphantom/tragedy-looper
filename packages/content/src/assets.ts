import type { ActionCardKind, DeckId, LocationId } from '@tragedy-looper/shared';
import rawManifest from './asset-manifest.json' with { type: 'json' };

export type AssetCategory = 'character' | 'action_card' | 'card_back' | 'board' | 'token';

export interface AssetManifestEntry {
  readonly id: string;
  readonly category: AssetCategory;
  readonly labelZh: string;
  readonly labelEn: string;
  readonly publicPath: string;
  readonly width: number;
  readonly height: number;
  readonly sourceWidth: number;
  readonly sourceHeight: number;
  readonly sourceBytes: number;
  readonly outputBytes: number;
  readonly sourceSha256: string;
  readonly deckId?: DeckId;
  readonly cardKind?: ActionCardKind;
  readonly oncePerLoop?: boolean;
  readonly locationId?: LocationId;
  readonly edition?: string;
  readonly theme?: string;
}

export interface AssetManifest {
  readonly schemaVersion: string;
  readonly scope: string;
  readonly stats: {
    readonly totalAssets: number;
    readonly sourceBytes: number;
    readonly outputBytes: number;
    readonly compressionRatio: number;
    readonly byCategory: Readonly<
      Record<string, { readonly count: number; readonly sourceBytes: number; readonly outputBytes: number }>
    >;
  };
  readonly assets: readonly AssetManifestEntry[];
}

/** 静态资源清单真源（仅供前端按需索引，严禁写入动态对局状态） */
export const ASSET_MANIFEST: AssetManifest = rawManifest as AssetManifest;

const assetsById = new Map<string, AssetManifestEntry>(
  ASSET_MANIFEST.assets.map((entry) => [entry.id, entry]),
);

export function getAssetById(id: string): AssetManifestEntry | undefined {
  return assetsById.get(id);
}

export function getAssetsByCategory(category: AssetCategory): readonly AssetManifestEntry[] {
  return ASSET_MANIFEST.assets.filter((entry) => entry.category === category);
}

export function getActionCardsByDeck(deckId: DeckId): readonly AssetManifestEntry[] {
  return ASSET_MANIFEST.assets.filter(
    (entry) => entry.category === 'action_card' && entry.deckId === deckId,
  );
}

export function getCardBackByDeck(deckId: DeckId): AssetManifestEntry | undefined {
  return ASSET_MANIFEST.assets.find(
    (entry) => entry.category === 'card_back' && entry.deckId === deckId,
  );
}

export function getLocationBoardAsset(locationId: LocationId): AssetManifestEntry | undefined {
  return ASSET_MANIFEST.assets.find(
    (entry) => entry.category === 'board' && entry.locationId === locationId,
  );
}
