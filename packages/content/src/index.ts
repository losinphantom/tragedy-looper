export {
  ASSET_MANIFEST,
  getActionCardsByDeck,
  getAssetById,
  getAssetsByCategory,
  getCardBackByDeck,
  getLocationBoardAsset,
  type AssetCategory,
  type AssetManifest,
  type AssetManifestEntry,
} from './assets.js';

export {
  CHARACTERS,
  CHARACTER_BY_ID,
  getCharacterById,
  type CharacterAbilityDef,
  type CharacterAbilityEffectCode,
  type CharacterDef,
  type MastermindUsableCondition,
} from './characters.js';

export {
  ACTION_CARDS,
  ACTION_CARD_BY_ID,
  getActionCardById,
  getActionCardDefsByDeck,
  type ActionCardDef,
  type ActionCardPriority,
} from './action-cards.js';

export {
  ROLES,
  ROLE_BY_ID,
  getRoleById,
  type RoleAbilityDef,
  type RoleAbilityEffectCode,
  type RoleDef,
} from './roles.js';

export {
  PLOTS,
  PLOT_BY_ID,
  getPlotById,
  type PlotDef,
  type PlotRoleRequirement,
  type PlotRuleDef,
  type PlotRuleEffectCode,
} from './plots.js';

export {
  INCIDENTS,
  INCIDENT_BY_ID,
  getIncidentById,
  type IncidentDef,
  type IncidentEffectCode,
} from './incidents.js';

export {
  TRAGEDY_SETS,
  TRAGEDY_SET_BY_ID,
  getTragedySetById,
  type TragedySetDef,
} from './tragedy-sets.js';

export {
  OFFICIAL_SCRIPTS,
  SCRIPT_BY_ID,
  getScriptById,
  getScriptByNumber,
  type ScriptCastEntry,
  type ScriptDef,
  type ScriptIncidentEntry,
  type ScriptLoopOption,
  type ScriptSpecialRule,
} from './scripts.js';

export {
  validateScriptDefinition,
  validateStaticCatalog,
  type ScriptValidationIssue,
  type ScriptValidationResult,
} from './validation.js';
