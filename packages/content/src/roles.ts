import type {
  AbilityTiming,
  GoodwillRefusalKind,
  LossKind,
  RoleId,
} from '@tragedy-looper/shared';

/** 身份能力强类型效果码（供 packages/engine 精确调度） */
export type RoleAbilityEffectCode =
  | 'key_person_death_loss'
  | 'killer_kill_key_person'
  | 'killer_kill_protagonists'
  | 'brain_add_intrigue'
  | 'cultist_ignore_forbid_intrigue'
  | 'serial_killer_lonely_kill'
  | 'conspiracy_theorist_add_paranoia'
  | 'friend_death_reveal_loss'
  | 'friend_revealed_loop_start_goodwill'
  | 'time_traveler_immortal'
  | 'time_traveler_ignore_forbid_goodwill'
  | 'time_traveler_low_goodwill_loss'
  | 'lover_grief_paranoia'
  | 'loved_one_grief_paranoia'
  | 'loved_one_kill_protagonists'
  | 'factor_gain_conspiracy_theorist_ability'
  | 'factor_gain_key_person_ability';

export interface RoleAbilityDef {
  readonly id: string;
  readonly timing: AbilityTiming;
  readonly mandatory: boolean;
  readonly lossKind?: LossKind;
  readonly effectCode: RoleAbilityEffectCode;
  readonly descriptionZh: string;
  readonly descriptionEn: string;
}

export interface RoleDef {
  readonly id: RoleId;
  readonly nameZh: string;
  readonly nameEn: string;
  /** 全剧本允许存在该身份的硬上限（null 表示无跨剧情上限） */
  readonly maxPerScript: number | null;
  readonly goodwillRefusal: GoodwillRefusalKind;
  /** 拥有不死特性（时间旅行者） */
  readonly immortal?: boolean;
  readonly abilities: readonly RoleAbilityDef[];
}

/** 基础盒 14 个去重身份完整目录（含路人 person） */
export const ROLES: readonly RoleDef[] = [
  {
    id: 'person',
    nameZh: '路人',
    nameEn: 'Person',
    maxPerScript: null,
    goodwillRefusal: 'none',
    abilities: [],
  },
  {
    id: 'key_person',
    nameZh: '关键人物',
    nameEn: 'Key Person',
    maxPerScript: null,
    goodwillRefusal: 'none',
    abilities: [
      {
        id: 'key_person_death_loss',
        timing: 'always',
        mandatory: true,
        lossKind: 'rule_loss',
        effectCode: 'key_person_death_loss',
        descriptionZh: '此角色死亡时，主角立即败北且当前轮回立即结束。',
        descriptionEn: 'When this character dies, the Protagonists immediately lose and the loop ends.',
      },
    ],
  },
  {
    id: 'killer',
    nameZh: '杀手',
    nameEn: 'Killer',
    maxPerScript: null,
    goodwillRefusal: 'optional',
    abilities: [
      {
        id: 'killer_kill_key_person',
        timing: 'day_end',
        mandatory: false,
        effectCode: 'killer_kill_key_person',
        descriptionZh: '夜晚阶段：若关键人物与本角色在同一区域且关键人物拥有至少 2 点阴谋，可杀死关键人物。',
        descriptionEn: 'At Day End: If the Key Person is in this location with at least 2 Intrigue, you may kill the Key Person.',
      },
      {
        id: 'killer_kill_protagonists',
        timing: 'day_end',
        mandatory: false,
        lossKind: 'protagonists_killed',
        effectCode: 'killer_kill_protagonists',
        descriptionZh: '夜晚阶段：若本角色拥有至少 4 点阴谋，可直接杀死主角结束本轮回。',
        descriptionEn: 'At Day End: If this character has at least 4 Intrigue, you may kill the Protagonists.',
      },
    ],
  },
  {
    id: 'brain',
    nameZh: '幕后黑手',
    nameEn: 'Brain',
    maxPerScript: null,
    goodwillRefusal: 'optional',
    abilities: [
      {
        id: 'brain_add_intrigue',
        timing: 'mastermind_ability',
        mandatory: false,
        effectCode: 'brain_add_intrigue',
        descriptionZh: '剧作家能力阶段：可在所在区域版图或同区域任一角色上放置 1 个阴谋标记。',
        descriptionEn: 'Mastermind Ability: You may place 1 Intrigue on this location or on any character in this location.',
      },
    ],
  },
  {
    id: 'cultist',
    nameZh: '邪教徒',
    nameEn: 'Cultist',
    maxPerScript: null,
    goodwillRefusal: 'mandatory',
    abilities: [
      {
        id: 'cultist_ignore_forbid_intrigue',
        timing: 'card_resolve',
        mandatory: false,
        effectCode: 'cultist_ignore_forbid_intrigue',
        descriptionZh: '翻牌结算阶段：可选择无视所在区域及同区域所有角色上的「阴谋禁止」牌效果。',
        descriptionEn: 'Card Resolve: You may ignore all Forbid Intrigue effects on this location and on all characters in this location.',
      },
    ],
  },
  {
    id: 'serial_killer',
    nameZh: '连环杀手',
    nameEn: 'Serial Killer',
    maxPerScript: null,
    goodwillRefusal: 'none',
    abilities: [
      {
        id: 'serial_killer_lonely_kill',
        timing: 'day_end',
        mandatory: true,
        effectCode: 'serial_killer_lonely_kill',
        descriptionZh: '夜晚阶段（强制）：若所在区域除自身外恰好有 1 名存活角色（尸体不计入），杀死该角色。',
        descriptionEn: 'At Day End (Mandatory): If there is exactly 1 other living character in this location, that character dies.',
      },
    ],
  },
  {
    id: 'conspiracy_theorist',
    nameZh: '误导者',
    nameEn: 'Conspiracy Theorist',
    maxPerScript: 1,
    goodwillRefusal: 'none',
    abilities: [
      {
        id: 'conspiracy_theorist_add_paranoia',
        timing: 'mastermind_ability',
        mandatory: false,
        effectCode: 'conspiracy_theorist_add_paranoia',
        descriptionZh: '剧作家能力阶段：可在同区域任一角色上放置 1 个不安标记。',
        descriptionEn: 'Mastermind Ability: You may place 1 Paranoia on any character in this location.',
      },
    ],
  },
  {
    id: 'curmudgeon',
    nameZh: '顽固分子',
    nameEn: 'Curmudgeon',
    maxPerScript: null,
    goodwillRefusal: 'optional',
    abilities: [],
  },
  {
    id: 'friend',
    nameZh: '挚友',
    nameEn: 'Friend',
    maxPerScript: 2,
    goodwillRefusal: 'none',
    abilities: [
      {
        id: 'friend_death_reveal_loss',
        timing: 'loop_end',
        mandatory: true,
        lossKind: 'rule_loss',
        effectCode: 'friend_death_reveal_loss',
        descriptionZh: '轮回结束（强制）：若此角色处于死亡状态，公开其身份且主角本轮回败北。',
        descriptionEn: 'At Loop End (Mandatory): If this character is dead, reveal its role and the Protagonists lose the loop.',
      },
      {
        id: 'friend_revealed_loop_start_goodwill',
        timing: 'loop_start',
        mandatory: true,
        effectCode: 'friend_revealed_loop_start_goodwill',
        descriptionZh: '轮回开始（强制）：若此角色身份在之前轮回已被公开，其获得 1 个友好标记。',
        descriptionEn: 'At Loop Start (Mandatory): If this character\'s role has already been revealed, place 1 Goodwill on them.',
      },
    ],
  },
  {
    id: 'time_traveler',
    nameZh: '时间旅行者',
    nameEn: 'Time Traveler',
    maxPerScript: null,
    goodwillRefusal: 'none',
    immortal: true,
    abilities: [
      {
        id: 'time_traveler_immortal',
        timing: 'always',
        mandatory: true,
        effectCode: 'time_traveler_immortal',
        descriptionZh: '常驻（强制）：此角色不会死亡（免疫一切致死效果）。',
        descriptionEn: 'Always (Mandatory): This character cannot die.',
      },
      {
        id: 'time_traveler_ignore_forbid_goodwill',
        timing: 'card_resolve',
        mandatory: true,
        effectCode: 'time_traveler_ignore_forbid_goodwill',
        descriptionZh: '翻牌结算阶段（强制）：无视打在此角色上的「友好禁止」牌。',
        descriptionEn: 'Card Resolve (Mandatory): Ignore Forbid Goodwill played on this character.',
      },
      {
        id: 'time_traveler_low_goodwill_loss',
        timing: 'last_day_end',
        mandatory: false,
        lossKind: 'rule_loss',
        effectCode: 'time_traveler_low_goodwill_loss',
        descriptionZh: '末日夜晚阶段：若此角色拥有 2 个或更少友好标记，剧作家可宣布主角败北并结束轮回。',
        descriptionEn: 'End of Last Day: If this character has 2 or fewer Goodwill, you may declare a Protagonist loss and end the loop.',
      },
    ],
  },
  {
    id: 'witch',
    nameZh: '女巫',
    nameEn: 'Witch',
    maxPerScript: null,
    goodwillRefusal: 'mandatory',
    abilities: [],
  },
  {
    id: 'lover',
    nameZh: '恋人',
    nameEn: 'Lover',
    maxPerScript: null,
    goodwillRefusal: 'none',
    abilities: [
      {
        id: 'lover_grief_paranoia',
        timing: 'always',
        mandatory: true,
        effectCode: 'lover_grief_paranoia',
        descriptionZh: '常驻（强制）：当病娇恋人（被爱者）死亡时，此角色立即获得 6 个不安标记。',
        descriptionEn: 'Always (Mandatory): When the Loved One dies, place 6 Paranoia on this character.',
      },
    ],
  },
  {
    id: 'loved_one',
    nameZh: '病娇恋人',
    nameEn: 'Loved One',
    maxPerScript: null,
    goodwillRefusal: 'none',
    abilities: [
      {
        id: 'loved_one_grief_paranoia',
        timing: 'always',
        mandatory: true,
        effectCode: 'loved_one_grief_paranoia',
        descriptionZh: '常驻（强制）：当恋人死亡时，此角色立即获得 6 个不安标记。',
        descriptionEn: 'Always (Mandatory): When the Lover dies, place 6 Paranoia on this character.',
      },
      {
        id: 'loved_one_kill_protagonists',
        timing: 'day_end',
        mandatory: false,
        lossKind: 'protagonists_killed',
        effectCode: 'loved_one_kill_protagonists',
        descriptionZh: '夜晚阶段：若此角色拥有至少 3 个不安标记且至少 1 个阴谋标记，剧作家可直接杀死主角。',
        descriptionEn: 'At Day End: If this character has at least 3 Paranoia and at least 1 Intrigue, you may kill the Protagonists.',
      },
    ],
  },
  {
    id: 'factor',
    nameZh: '因子',
    nameEn: 'Factor',
    maxPerScript: null,
    goodwillRefusal: 'optional',
    abilities: [
      {
        id: 'factor_gain_conspiracy_theorist_ability',
        timing: 'always',
        mandatory: true,
        effectCode: 'factor_gain_conspiracy_theorist_ability',
        descriptionZh: '常驻（强制）：当学校版图上有至少 2 个阴谋标记时，此角色获得误导者的能力（身份本身不变）。',
        descriptionEn: 'Always (Mandatory): While the School has at least 2 Intrigue, this character gains the Conspiracy Theorist\'s ability (but not the role).',
      },
      {
        id: 'factor_gain_key_person_ability',
        timing: 'always',
        mandatory: true,
        effectCode: 'factor_gain_key_person_ability',
        descriptionZh: '常驻（强制）：当都市版图上有至少 2 个阴谋标记时，此角色获得关键人物的能力（身份本身不变）。',
        descriptionEn: 'Always (Mandatory): While the City has at least 2 Intrigue, this character gains the Key Person\'s ability (but not the role).',
      },
    ],
  },
] as const;

export const ROLE_BY_ID: Readonly<Record<RoleId, RoleDef>> = Object.fromEntries(
  ROLES.map((role) => [role.id, role]),
) as Record<RoleId, RoleDef>;

export function getRoleById(id: RoleId): RoleDef {
  return ROLE_BY_ID[id];
}
