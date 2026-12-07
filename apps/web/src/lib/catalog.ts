/**
 * 公开静态目录与素材索引（仅导入公开角色/行动牌/身份/剧情/事件说明与素材清单，
 * 严禁从此处导入官方剧本真值目录）。
 */
import {
  ACTION_CARD_BY_ID, CHARACTER_BY_ID, INCIDENT_BY_ID, PLOT_BY_ID, ROLE_BY_ID, TRAGEDY_SET_BY_ID,
  getAssetById, type ActionCardDef, type CharacterDef,
} from '@tragedy-looper/content';
import type {
  ActionCardId, CharacterId, DeckId, IncidentId, LocationId, PlotId, RoleId, TragedySetId,
} from '@tragedy-looper/shared';
import { DECK_META } from './labels';

export function characterDef(id: CharacterId): CharacterDef {
  return CHARACTER_BY_ID[id];
}

export function characterName(id: CharacterId): string {
  return CHARACTER_BY_ID[id]?.nameZh ?? id;
}

export function cardDef(id: ActionCardId): ActionCardDef {
  return ACTION_CARD_BY_ID[id];
}

export function roleName(id: RoleId): string {
  return ROLE_BY_ID[id]?.nameZh ?? id;
}

export function roleDef(id: RoleId) {
  return ROLE_BY_ID[id];
}

export function plotName(id: PlotId): string {
  return PLOT_BY_ID[id]?.nameZh ?? id;
}

export function plotDef(id: PlotId) {
  return PLOT_BY_ID[id];
}

export function incidentName(id: IncidentId): string {
  return INCIDENT_BY_ID[id]?.nameZh ?? id;
}

export function incidentDef(id: IncidentId) {
  return INCIDENT_BY_ID[id];
}

export function tragedySet(id: TragedySetId) {
  return TRAGEDY_SET_BY_ID[id];
}

function assetPath(id: string): string {
  return getAssetById(id)?.publicPath ?? '';
}

export const characterImage = (id: CharacterId): string => assetPath(id);
export const cardImage = (id: ActionCardId): string => assetPath(id);
export const cardBackImage = (deckId: DeckId): string => assetPath(DECK_META[deckId].backAssetId);
export const boardImage = (id: LocationId): string => assetPath(`board_${id}`);
export const tokenImage = (id: string): string => assetPath(`token_${id}`);

/** 某副牌组的全部行动牌（固定顺序，与素材清单一致） */
export function deckCards(deckId: DeckId): readonly ActionCardDef[] {
  return Object.values(ACTION_CARD_BY_ID).filter((card) => card.deckId === deckId);
}
