import {
  getActionCardById,
  getActionCardDefsByDeck,
  getCharacterById,
  getIncidentById,
  getPlotById,
  getRoleById,
  getScriptById,
  getTragedySetById,
  type ActionCardDef,
  type CharacterAbilityDef,
  type CharacterDef,
  type IncidentDef,
  type PlotDef,
  type RoleDef,
  type ScriptDef,
  type TragedySetDef,
} from '@tragedy-looper/content';
import {
  LOCATION_BY_ID,
  LOCATION_IDS,
  type ActionCardId,
  type CharacterId,
  type DeckId,
  type IncidentId,
  type LocationId,
  type PlotId,
  type RoleId,
  type ScriptId,
  type TragedySetId,
} from '@tragedy-looper/shared';

// ============================================================================
// 静态规则目录访问层（100% 委托单一真源 @tragedy-looper/content，严禁入动态状态）
// ============================================================================

export const ALL_LOCATIONS: readonly LocationId[] = LOCATION_IDS;

export function getLocationNameZh(locationId: LocationId): string {
  return LOCATION_BY_ID[locationId].nameZh;
}

export function getCharacterDef(id: CharacterId): CharacterDef {
  const def = getCharacterById(id);
  if (!def) {
    throw new Error(`未知的角色 ID：${String(id)}`);
  }
  return def;
}

export function getActionCardDef(id: ActionCardId): ActionCardDef {
  const def = getActionCardById(id);
  if (!def) {
    throw new Error(`未知的行动牌 ID：${String(id)}`);
  }
  return def;
}

export function getDeckCardDefs(deckId: DeckId): readonly ActionCardDef[] {
  return getActionCardDefsByDeck(deckId);
}

export function getRoleDef(id: RoleId): RoleDef {
  const def = getRoleById(id);
  if (!def) {
    throw new Error(`未知的身份 ID：${String(id)}`);
  }
  return def;
}

export function getPlotDef(id: PlotId): PlotDef {
  const def = getPlotById(id);
  if (!def) {
    throw new Error(`未知的剧情 ID：${String(id)}`);
  }
  return def;
}

export function getIncidentDef(id: IncidentId): IncidentDef {
  const def = getIncidentById(id);
  if (!def) {
    throw new Error(`未知的事件 ID：${String(id)}`);
  }
  return def;
}

export function getTragedySetDef(id: TragedySetId): TragedySetDef {
  const def = getTragedySetById(id);
  if (!def) {
    throw new Error(`未知的剧集 ID：${String(id)}`);
  }
  return def;
}

export function getOfficialScriptDef(id: ScriptId): ScriptDef {
  const def = getScriptById(id);
  if (!def) {
    throw new Error(`未知的官方剧本 ID：${String(id)}`);
  }
  return def;
}

export function isHenchmanChooseEachLoop(characterId: CharacterId): boolean {
  const def = getCharacterDef(characterId);
  return def.abilities.some((ab) => ab.effectCode === 'henchman_choose_start_location_each_loop');
}

export function hasBossTurfPassive(characterId: CharacterId): boolean {
  const def = getCharacterDef(characterId);
  return def.abilities.some((ab) => ab.effectCode === 'boss_turf_presence');
}

export function findCharacterAbility(
  characterId: CharacterId,
  abilityId: string,
): CharacterAbilityDef | undefined {
  return getCharacterDef(characterId).abilities.find(
    (ab) => ab.kind === 'active' && ab.id === abilityId,
  );
}
