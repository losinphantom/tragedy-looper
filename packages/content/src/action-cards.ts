import type {
  ActionCardId,
  ActionCardKind,
  CardTargetKind,
  DeckId,
  ProtagonistDeckId,
} from '@tragedy-looper/shared';

/** 行动牌 4 阶结算优先级（DESIGN.md R-02）：1=禁移动, 2=移动, 3=其他禁止, 4=效果牌 */
export type ActionCardPriority = 1 | 2 | 3 | 4;

export interface ActionCardDef {
  readonly id: ActionCardId;
  readonly deckId: DeckId;
  readonly kind: ActionCardKind;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly oncePerLoop: boolean;
  readonly priority: ActionCardPriority;
  /** 规则允许盖放的目标类别（原书 p.22 允许任意牌盖在地点上作虚张声势，故均为 'any'） */
  readonly legalTargets: CardTargetKind;
  readonly canTargetLocation: boolean;
  readonly canTargetCharacter: boolean;
  /** 打在地点上是否产生实际规则效果（仅阴谋类与阴谋禁止为 true，其余为虚张声势） */
  readonly hasEffectOnLocation: boolean;
  /** 打在角色上是否产生实际规则效果 */
  readonly hasEffectOnCharacter: boolean;
}

interface ActionCardKindMeta {
  readonly nameZh: string;
  readonly nameEn: string;
  readonly priority: ActionCardPriority;
  readonly hasEffectOnLocation: boolean;
  readonly hasEffectOnCharacter: boolean;
}

const CARD_KIND_META: Readonly<Record<ActionCardKind, ActionCardKindMeta>> = {
  forbid_movement: {
    nameZh: '移动禁止',
    nameEn: 'Forbid Movement',
    priority: 1,
    hasEffectOnLocation: false,
    hasEffectOnCharacter: true,
  },
  move_vertical: {
    nameZh: '移动↕',
    nameEn: 'Movement - Vertical',
    priority: 2,
    hasEffectOnLocation: false,
    hasEffectOnCharacter: true,
  },
  move_horizontal: {
    nameZh: '移动↔',
    nameEn: 'Movement - Horizontal',
    priority: 2,
    hasEffectOnLocation: false,
    hasEffectOnCharacter: true,
  },
  move_diagonal: {
    nameZh: '移动×',
    nameEn: 'Movement - Diagonal',
    priority: 2,
    hasEffectOnLocation: false,
    hasEffectOnCharacter: true,
  },
  forbid_intrigue: {
    nameZh: '阴谋禁止',
    nameEn: 'Forbid Intrigue',
    priority: 3,
    hasEffectOnLocation: true,
    hasEffectOnCharacter: true,
  },
  forbid_paranoia: {
    nameZh: '不安禁止',
    nameEn: 'Forbid Paranoia',
    priority: 3,
    hasEffectOnLocation: false,
    hasEffectOnCharacter: true,
  },
  forbid_goodwill: {
    nameZh: '友好禁止',
    nameEn: 'Forbid Goodwill',
    priority: 3,
    hasEffectOnLocation: false,
    hasEffectOnCharacter: true,
  },
  paranoia_plus_1: {
    nameZh: '不安+1',
    nameEn: 'Paranoia +1',
    priority: 4,
    hasEffectOnLocation: false,
    hasEffectOnCharacter: true,
  },
  paranoia_minus_1: {
    nameZh: '不安-1',
    nameEn: 'Paranoia -1',
    priority: 4,
    hasEffectOnLocation: false,
    hasEffectOnCharacter: true,
  },
  goodwill_plus_1: {
    nameZh: '友好+1',
    nameEn: 'Goodwill +1',
    priority: 4,
    hasEffectOnLocation: false,
    hasEffectOnCharacter: true,
  },
  goodwill_plus_2: {
    nameZh: '友好+2',
    nameEn: 'Goodwill +2',
    priority: 4,
    hasEffectOnLocation: false,
    hasEffectOnCharacter: true,
  },
  intrigue_plus_1: {
    nameZh: '阴谋+1',
    nameEn: 'Intrigue +1',
    priority: 4,
    hasEffectOnLocation: true,
    hasEffectOnCharacter: true,
  },
  intrigue_plus_2: {
    nameZh: '阴谋+2',
    nameEn: 'Intrigue +2',
    priority: 4,
    hasEffectOnLocation: true,
    hasEffectOnCharacter: true,
  },
} as const;

function createCard(
  id: ActionCardId,
  deckId: DeckId,
  kind: ActionCardKind,
  oncePerLoop: boolean,
  nameZhOverride?: string,
  nameEnOverride?: string,
): ActionCardDef {
  const meta = CARD_KIND_META[kind];
  return {
    id,
    deckId,
    kind,
    nameZh: nameZhOverride ?? meta.nameZh,
    nameEn: nameEnOverride ?? meta.nameEn,
    oncePerLoop,
    priority: meta.priority,
    legalTargets: 'any',
    canTargetLocation: true,
    canTargetCharacter: true,
    hasEffectOnLocation: meta.hasEffectOnLocation,
    hasEffectOnCharacter: meta.hasEffectOnCharacter,
  };
}

function buildProtagonistDeckCards(
  deckId: ProtagonistDeckId,
  prefix: 'deck0' | 'deck1' | 'deck2',
): readonly ActionCardDef[] {
  return [
    createCard(`${prefix}_paranoia_plus_1`, deckId, 'paranoia_plus_1', false),
    createCard(`${prefix}_paranoia_minus_1`, deckId, 'paranoia_minus_1', true),
    createCard(`${prefix}_goodwill_plus_1`, deckId, 'goodwill_plus_1', false),
    createCard(`${prefix}_goodwill_plus_2`, deckId, 'goodwill_plus_2', true),
    createCard(`${prefix}_forbid_intrigue`, deckId, 'forbid_intrigue', false),
    createCard(`${prefix}_move_vertical`, deckId, 'move_vertical', false),
    createCard(`${prefix}_move_horizontal`, deckId, 'move_horizontal', false),
    createCard(`${prefix}_forbid_movement`, deckId, 'forbid_movement', true),
  ];
}

/** 基础盒 34 张行动牌完整定义（10 张剧作家牌 + 3 副 × 8 张主角牌） */
export const ACTION_CARDS: readonly ActionCardDef[] = [
  createCard('mm_paranoia_plus_1_a', 'mastermind', 'paranoia_plus_1', false, '不安+1（#1）', 'Paranoia +1 (#1)'),
  createCard('mm_paranoia_plus_1_b', 'mastermind', 'paranoia_plus_1', false, '不安+1（#2）', 'Paranoia +1 (#2)'),
  createCard('mm_paranoia_minus_1', 'mastermind', 'paranoia_minus_1', false),
  createCard('mm_forbid_paranoia', 'mastermind', 'forbid_paranoia', false),
  createCard('mm_forbid_goodwill', 'mastermind', 'forbid_goodwill', false),
  createCard('mm_intrigue_plus_1', 'mastermind', 'intrigue_plus_1', false),
  createCard('mm_intrigue_plus_2', 'mastermind', 'intrigue_plus_2', true),
  createCard('mm_move_vertical', 'mastermind', 'move_vertical', false),
  createCard('mm_move_horizontal', 'mastermind', 'move_horizontal', false),
  createCard('mm_move_diagonal', 'mastermind', 'move_diagonal', true),
  ...buildProtagonistDeckCards('deck_0', 'deck0'),
  ...buildProtagonistDeckCards('deck_1', 'deck1'),
  ...buildProtagonistDeckCards('deck_2', 'deck2'),
] as const;

export const ACTION_CARD_BY_ID: Readonly<Record<ActionCardId, ActionCardDef>> = Object.fromEntries(
  ACTION_CARDS.map((card) => [card.id, card]),
) as Record<ActionCardId, ActionCardDef>;

export function getActionCardById(id: ActionCardId): ActionCardDef {
  return ACTION_CARD_BY_ID[id];
}

export function getActionCardDefsByDeck(deckId: DeckId): readonly ActionCardDef[] {
  return ACTION_CARDS.filter((card) => card.deckId === deckId);
}
