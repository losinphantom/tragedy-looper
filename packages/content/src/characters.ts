import type { CharacterId, CharacterTrait, LocationId } from '@tragedy-looper/shared';

/** 角色能力强类型效果码（供 packages/engine 直接分派，杜绝自然语言解析） */
export type CharacterAbilityEffectCode =
  | 'remove_paranoia_other_student_same_location'
  | 'add_goodwill_character_same_location'
  | 'recover_once_per_loop_card_leader'
  | 'mystery_boy_plotless_role'
  | 'reveal_self_role'
  | 'remove_intrigue_shrine'
  | 'reveal_role_character_same_location'
  | 'kill_other_character_same_location'
  | 'revive_corpse_same_location'
  | 'godly_being_delayed_entry'
  | 'reveal_incident_culprit_any'
  | 'remove_intrigue_same_location_or_character'
  | 'reveal_incident_culprit_occurred_this_loop'
  | 'place_guard_marker_same_location'
  | 'reveal_other_active_subplot'
  | 'remove_paranoia_other_character_same_location'
  | 'add_goodwill_other_character_same_location'
  | 'add_paranoia_other_character_any_location'
  | 'add_intrigue_same_location_or_character'
  | 'boss_turf_presence'
  | 'reveal_other_role_in_turf'
  | 'adjust_paranoia_other_character_same_location'
  | 'revoke_patient_forbidden_locations'
  | 'remove_paranoia_panicked_other_same_location'
  | 'henchman_choose_start_location_each_loop'
  | 'suppress_self_incidents_this_loop';

/** 剧作家亦可主动发动该角色好感能力的条件（如医生 2 心能力） */
export interface MastermindUsableCondition {
  /** 角色当前身份必须拥有友好拒绝（optional 或 mandatory） */
  readonly requiresGoodwillRefusal: boolean;
  /** 中文扫描卡面原文：被放置 ≥ 2 个友好标记（Goodwill） */
  readonly minGoodwill: number;
  /** 可触发阶段：剧作家能力阶段 */
  readonly timing: 'mastermind_ability';
}

export interface CharacterAbilityDef {
  readonly id: string;
  readonly kind: 'passive' | 'active';
  readonly goodwillRank?: number;
  readonly minLoop?: number;
  readonly timesPerLoop?: number;
  readonly restrictedToLocations?: readonly LocationId[];
  readonly immuneToGoodwillRefusal?: boolean;
  readonly mastermindUsableCondition?: MastermindUsableCondition;
  readonly effectCode: CharacterAbilityEffectCode;
  readonly descriptionZh: string;
  readonly descriptionEn: string;
}

export interface CharacterDef {
  readonly id: CharacterId;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly paranoiaLimit: number;
  readonly traits: readonly CharacterTrait[];
  readonly initialLocations: readonly LocationId[];
  readonly forbiddenLocations: readonly LocationId[];
  /** 是否要求剧本固定指定初始地点（手下为每轮回开始剧作家四选一，故为 false） */
  readonly requiresScriptStartLocation: boolean;
  /** 是否要求剧本指定延迟入场轮回（神格） */
  readonly requiresEntersOnLoop: boolean;
  /** 是否要求剧本指定领地（大人物） */
  readonly requiresTurf: boolean;
  /** 是否强制持有当前所选剧情之外的非路人身份（意外因素） */
  readonly plotlessRoleOnly: boolean;
  readonly abilities: readonly CharacterAbilityDef[];
}

/**
 * 基础盒 18 名 NPC 角色完整目录。
 * 全部数值、初始地点、禁入地点、特征标签与能力文字均严格以项目实际渲染的 18 张中文扫描卡面
 * （apps/web/public/assets/characters/*.webp）逐张双盲目视核验结果为准，确保所见即所得（R-11）。
 */
export const CHARACTERS: readonly CharacterDef[] = [
  {
    id: 'boy_student',
    nameZh: '男学生',
    nameEn: 'Boy Student',
    paranoiaLimit: 2,
    traits: ['student', 'boy'],
    initialLocations: ['school'],
    forbiddenLocations: [],
    requiresScriptStartLocation: false,
    requiresEntersOnLoop: false,
    requiresTurf: false,
    plotlessRoleOnly: false,
    abilities: [
      {
        id: 'boy_student_calm_student',
        kind: 'active',
        goodwillRank: 2,
        effectCode: 'remove_paranoia_other_student_same_location',
        descriptionZh: '将位于同区域的除自身以外的一名学生上的一个不安标记移除。',
        descriptionEn: 'Remove 1 Paranoia from another Student in the same location.',
      },
    ],
  },
  {
    id: 'girl_student',
    nameZh: '女学生',
    nameEn: 'Girl Student',
    paranoiaLimit: 3,
    traits: ['student', 'girl'],
    initialLocations: ['school'],
    forbiddenLocations: [],
    requiresScriptStartLocation: false,
    requiresEntersOnLoop: false,
    requiresTurf: false,
    plotlessRoleOnly: false,
    abilities: [
      {
        id: 'girl_student_calm_student',
        kind: 'active',
        goodwillRank: 2,
        effectCode: 'remove_paranoia_other_student_same_location',
        descriptionZh: '将位于同区域的除自身以外的一名学生上的一个不安标记移除。',
        descriptionEn: 'Remove 1 Paranoia from another Student in the same location.',
      },
    ],
  },
  {
    id: 'rich_mans_daughter',
    nameZh: '大小姐',
    nameEn: "Rich Man's Daughter",
    paranoiaLimit: 1,
    traits: ['student', 'girl'],
    initialLocations: ['school'],
    forbiddenLocations: [],
    requiresScriptStartLocation: false,
    requiresEntersOnLoop: false,
    requiresTurf: false,
    plotlessRoleOnly: false,
    abilities: [
      {
        id: 'rich_mans_daughter_add_goodwill',
        kind: 'active',
        goodwillRank: 3,
        restrictedToLocations: ['school', 'city'],
        effectCode: 'add_goodwill_character_same_location',
        descriptionZh: '不在学校或者都市的话就无法被使用。在同一区域的一个角色上放置一个友好标记。',
        descriptionEn: 'Usable only in School or City. Place 1 Goodwill on a character in the same location.',
      },
    ],
  },
  {
    id: 'class_rep',
    nameZh: '班长',
    nameEn: 'Class Rep',
    paranoiaLimit: 2,
    traits: ['student', 'girl'],
    initialLocations: ['school'],
    forbiddenLocations: [],
    requiresScriptStartLocation: false,
    requiresEntersOnLoop: false,
    requiresTurf: false,
    plotlessRoleOnly: false,
    abilities: [
      {
        id: 'class_rep_recover_card',
        kind: 'active',
        goodwillRank: 2,
        timesPerLoop: 1,
        effectCode: 'recover_once_per_loop_card_leader',
        descriptionZh: '领队从自己的行动牌弃牌中，选择一张每轮回只能使用一次的行动牌，将其返回手牌。',
        descriptionEn: 'Once per loop: The Leader returns 1 of their used once-per-loop action cards to their hand.',
      },
    ],
  },
  {
    id: 'mystery_boy',
    nameZh: '意外因素',
    nameEn: 'Mystery Boy',
    paranoiaLimit: 3,
    traits: ['student', 'boy'],
    initialLocations: ['school'],
    forbiddenLocations: [],
    requiresScriptStartLocation: false,
    requiresEntersOnLoop: false,
    requiresTurf: false,
    plotlessRoleOnly: true,
    abilities: [
      {
        id: 'mystery_boy_plotless_role',
        kind: 'passive',
        effectCode: 'mystery_boy_plotless_role',
        descriptionZh: '制作脚本时无法对这个角色分配剧情内身份，且不作为路人角色，而是成为所选剧情没有包含的一个身份。',
        descriptionEn: 'Always has a role not included in the current script plots (and is not a Person).',
      },
      {
        id: 'mystery_boy_reveal_self',
        kind: 'active',
        goodwillRank: 3,
        minLoop: 2,
        immuneToGoodwillRefusal: true,
        effectCode: 'reveal_self_role',
        descriptionZh: '不是第二个以上的轮回就不能使用。公开这个角色的身份。这个能力不能被友好无视或者绝对友好无视拒绝。',
        descriptionEn: 'Usable only from Loop 2 onward. Reveal this character\'s role. Cannot be refused by Goodwill Refusal.',
      },
    ],
  },
  {
    id: 'shrine_maiden',
    nameZh: '巫女',
    nameEn: 'Shrine Maiden',
    paranoiaLimit: 2,
    traits: ['student', 'girl'],
    initialLocations: ['shrine'],
    forbiddenLocations: ['city'],
    requiresScriptStartLocation: false,
    requiresEntersOnLoop: false,
    requiresTurf: false,
    plotlessRoleOnly: false,
    abilities: [
      {
        id: 'shrine_maiden_remove_shrine_intrigue',
        kind: 'active',
        goodwillRank: 3,
        restrictedToLocations: ['shrine'],
        effectCode: 'remove_intrigue_shrine',
        descriptionZh: '不在神社的话就无法使用。移除一个位于神社的阴谋标记。',
        descriptionEn: 'Usable only in the Shrine. Remove 1 Intrigue from the Shrine.',
      },
      {
        id: 'shrine_maiden_reveal_role',
        kind: 'active',
        goodwillRank: 5,
        timesPerLoop: 1,
        effectCode: 'reveal_role_character_same_location',
        descriptionZh: '每轮回限用1次。公开位于同一区域的一名角色的身份。',
        descriptionEn: 'Once per loop: Reveal the role of a character in the same location.',
      },
    ],
  },
  {
    id: 'alien',
    nameZh: '异世界人',
    nameEn: 'Alien',
    paranoiaLimit: 2,
    traits: ['girl'],
    initialLocations: ['shrine'],
    forbiddenLocations: ['hospital'],
    requiresScriptStartLocation: false,
    requiresEntersOnLoop: false,
    requiresTurf: false,
    plotlessRoleOnly: false,
    abilities: [
      {
        id: 'alien_kill_character',
        kind: 'active',
        goodwillRank: 4,
        timesPerLoop: 1,
        effectCode: 'kill_other_character_same_location',
        descriptionZh: '每轮回限用1次。使自身以外的同一区域的一名角色死亡。',
        descriptionEn: 'Once per loop: Kill another character in the same location.',
      },
      {
        id: 'alien_revive_corpse',
        kind: 'active',
        goodwillRank: 5,
        timesPerLoop: 1,
        effectCode: 'revive_corpse_same_location',
        descriptionZh: '每轮回限用1次。使同一区域的一具尸体复活。',
        descriptionEn: 'Once per loop: Revive a corpse in the same location.',
      },
    ],
  },
  {
    id: 'godly_being',
    nameZh: '神格',
    nameEn: 'Godly Being',
    paranoiaLimit: 3,
    traits: ['man', 'woman'],
    initialLocations: ['shrine'],
    forbiddenLocations: [],
    requiresScriptStartLocation: false,
    requiresEntersOnLoop: true,
    requiresTurf: false,
    plotlessRoleOnly: false,
    abilities: [
      {
        id: 'godly_being_delayed_entry',
        kind: 'passive',
        effectCode: 'godly_being_delayed_entry',
        descriptionZh: '制作脚本时预先指定一个轮回数，未到该轮回前在配置角色时不会出现。',
        descriptionEn: 'Enters the game at the Shrine starting on the loop number specified by the script.',
      },
      {
        id: 'godly_being_reveal_culprit',
        kind: 'active',
        goodwillRank: 3,
        timesPerLoop: 1,
        effectCode: 'reveal_incident_culprit_any',
        descriptionZh: '每轮回限用1次。公开一起事件的犯人。',
        descriptionEn: 'Once per loop: Reveal the culprit of any 1 scheduled incident.',
      },
      {
        id: 'godly_being_remove_intrigue',
        kind: 'active',
        goodwillRank: 5,
        effectCode: 'remove_intrigue_same_location_or_character',
        descriptionZh: '从同一区域的一名角色身上，或者从所在区域的版图上移走一个阴谋标记。',
        descriptionEn: 'Remove 1 Intrigue from this location or from a character in the same location.',
      },
    ],
  },
  {
    id: 'police_officer',
    nameZh: '刑警',
    nameEn: 'Police Officer',
    paranoiaLimit: 3,
    traits: ['adult', 'man'],
    initialLocations: ['city'],
    forbiddenLocations: [],
    requiresScriptStartLocation: false,
    requiresEntersOnLoop: false,
    requiresTurf: false,
    plotlessRoleOnly: false,
    abilities: [
      {
        id: 'police_officer_investigate_culprit',
        kind: 'active',
        goodwillRank: 4,
        timesPerLoop: 1,
        effectCode: 'reveal_incident_culprit_occurred_this_loop',
        descriptionZh: '每轮回限用1次。公开这个轮回发生的一个事件的犯人。',
        descriptionEn: 'Once per loop: Reveal the culprit of an incident that has occurred this loop.',
      },
      {
        id: 'police_officer_place_guard',
        kind: 'active',
        goodwillRank: 5,
        timesPerLoop: 1,
        effectCode: 'place_guard_marker_same_location',
        descriptionZh: '每轮回限用1次。于同一区域的其中一名角色上放置一枚守护标记；该角色即将死亡时改为移除守护标记阻止死亡。',
        descriptionEn: 'Once per loop: Place a Guard marker on a character in the same location to prevent their next death.',
      },
    ],
  },
  {
    id: 'office_worker',
    nameZh: '上班族',
    nameEn: 'Office Worker',
    paranoiaLimit: 2,
    traits: ['adult', 'man'],
    initialLocations: ['city'],
    forbiddenLocations: ['school'],
    requiresScriptStartLocation: false,
    requiresEntersOnLoop: false,
    requiresTurf: false,
    plotlessRoleOnly: false,
    abilities: [
      {
        id: 'office_worker_reveal_self',
        kind: 'active',
        goodwillRank: 3,
        effectCode: 'reveal_self_role',
        descriptionZh: '公开这个角色的身份。',
        descriptionEn: 'Reveal this character\'s role.',
      },
    ],
  },
  {
    id: 'informer',
    nameZh: '情报贩子',
    nameEn: 'Informer',
    paranoiaLimit: 3,
    traits: ['adult', 'woman'],
    initialLocations: ['city'],
    forbiddenLocations: [],
    requiresScriptStartLocation: false,
    requiresEntersOnLoop: false,
    requiresTurf: false,
    plotlessRoleOnly: false,
    abilities: [
      {
        id: 'informer_reveal_subplot',
        kind: 'active',
        goodwillRank: 5,
        timesPerLoop: 1,
        effectCode: 'reveal_other_active_subplot',
        descriptionZh: '每轮回限用1次。宣言一个支线的名称，剧作家需从已使用的支线中公开一个并非所宣言的支线。',
        descriptionEn: 'Once per loop: The Leader names any subplot; the Mastermind reveals a different active subplot.',
      },
    ],
  },
  {
    id: 'pop_idol',
    nameZh: '偶像',
    nameEn: 'Pop Idol',
    paranoiaLimit: 2,
    traits: ['student', 'girl'],
    initialLocations: ['city'],
    forbiddenLocations: [],
    requiresScriptStartLocation: false,
    requiresEntersOnLoop: false,
    requiresTurf: false,
    plotlessRoleOnly: false,
    abilities: [
      {
        id: 'pop_idol_remove_paranoia',
        kind: 'active',
        goodwillRank: 3,
        effectCode: 'remove_paranoia_other_character_same_location',
        descriptionZh: '从自身以外同一区域的一名角色上移除一个不安标记。',
        descriptionEn: 'Remove 1 Paranoia from another character in the same location.',
      },
      {
        id: 'pop_idol_add_goodwill',
        kind: 'active',
        goodwillRank: 4,
        effectCode: 'add_goodwill_other_character_same_location',
        descriptionZh: '在自身以外同一区域的一名角色上放置一个友好标记。',
        descriptionEn: 'Place 1 Goodwill on another character in the same location.',
      },
    ],
  },
  {
    id: 'journalist',
    nameZh: '媒体记者',
    nameEn: 'Journalist',
    paranoiaLimit: 2,
    traits: ['adult', 'man'],
    initialLocations: ['city'],
    forbiddenLocations: [],
    requiresScriptStartLocation: false,
    requiresEntersOnLoop: false,
    requiresTurf: false,
    plotlessRoleOnly: false,
    abilities: [
      {
        id: 'journalist_add_paranoia',
        kind: 'active',
        goodwillRank: 2,
        effectCode: 'add_paranoia_other_character_any_location',
        descriptionZh: '在自身以外的一名角色上放置一个不安标记（不限区域）。',
        descriptionEn: 'Place 1 Paranoia on any other character (regardless of location).',
      },
      {
        id: 'journalist_add_intrigue',
        kind: 'active',
        goodwillRank: 2,
        effectCode: 'add_intrigue_same_location_or_character',
        descriptionZh: '在同一区域的一名角色上，或者在所在区域的版图上放置一个阴谋标记。',
        descriptionEn: 'Place 1 Intrigue on this location or on a character in the same location.',
      },
    ],
  },
  {
    id: 'boss',
    nameZh: '大人物',
    nameEn: 'Boss',
    paranoiaLimit: 4,
    traits: ['adult', 'man'],
    initialLocations: ['city'],
    forbiddenLocations: [],
    requiresScriptStartLocation: false,
    requiresEntersOnLoop: false,
    requiresTurf: true,
    plotlessRoleOnly: false,
    abilities: [
      {
        id: 'boss_turf_presence',
        kind: 'passive',
        effectCode: 'boss_turf_presence',
        descriptionZh: '制作脚本时指定一个区域版图作为领地并放置地盘指示物。剧作家使用此角色能力时，可视此角色处于领地中来使用。',
        descriptionEn: 'A script-designated location is marked as Turf. When using this character\'s Mastermind/role abilities, Boss may be regarded as being in his Turf.',
      },
      {
        id: 'boss_reveal_role_in_turf',
        kind: 'active',
        goodwillRank: 5,
        timesPerLoop: 1,
        effectCode: 'reveal_other_role_in_turf',
        descriptionZh: '每轮回限用1次。公开自身以外处于领地内的一名角色的身份。',
        descriptionEn: 'Once per loop: Reveal the role of another character located in Boss\'s Turf.',
      },
    ],
  },
  {
    id: 'doctor',
    nameZh: '医生',
    nameEn: 'Doctor',
    paranoiaLimit: 2,
    traits: ['adult', 'man'],
    initialLocations: ['hospital'],
    forbiddenLocations: [],
    requiresScriptStartLocation: false,
    requiresEntersOnLoop: false,
    requiresTurf: false,
    plotlessRoleOnly: false,
    abilities: [
      {
        id: 'doctor_adjust_paranoia',
        kind: 'active',
        goodwillRank: 2,
        mastermindUsableCondition: {
          requiresGoodwillRefusal: true,
          minGoodwill: 2,
          timing: 'mastermind_ability',
        },
        effectCode: 'adjust_paranoia_other_character_same_location',
        descriptionZh: '移除自身以外同一区域的一名角色的一个不安标记，或者放置一个不安标记。此角色若具有友好无视且被放置了 2 个或以上友好标记，则在剧作家能力阶段剧作家也可使用此能力。',
        descriptionEn: 'Place or remove 1 Paranoia on another character in the same location. If Doctor has Goodwill Refusal and at least 2 Goodwill, the Mastermind may also use this ability during the Mastermind Ability step.',
      },
      {
        id: 'doctor_release_patient',
        kind: 'active',
        goodwillRank: 3,
        effectCode: 'revoke_patient_forbidden_locations',
        descriptionZh: '这个轮回中，入院患者不再有禁止进入的区域，可以移动到医院以外的地方。',
        descriptionEn: 'For the rest of this loop, Patient has no forbidden locations and may leave the Hospital.',
      },
    ],
  },
  {
    id: 'patient',
    nameZh: '入院患者',
    nameEn: 'Patient',
    paranoiaLimit: 2,
    traits: ['boy'],
    initialLocations: ['hospital'],
    forbiddenLocations: ['shrine', 'city', 'school'],
    requiresScriptStartLocation: false,
    requiresEntersOnLoop: false,
    requiresTurf: false,
    plotlessRoleOnly: false,
    abilities: [],
  },
  {
    id: 'nurse',
    nameZh: '护士',
    nameEn: 'Nurse',
    paranoiaLimit: 3,
    traits: ['adult', 'woman'],
    initialLocations: ['hospital'],
    forbiddenLocations: [],
    requiresScriptStartLocation: false,
    requiresEntersOnLoop: false,
    requiresTurf: false,
    plotlessRoleOnly: false,
    abilities: [
      {
        id: 'nurse_calm_panicked',
        kind: 'active',
        goodwillRank: 2,
        immuneToGoodwillRefusal: true,
        effectCode: 'remove_paranoia_panicked_other_same_location',
        descriptionZh: '将自身以外与自身在同一区域的一名不安标记达到不安临界以上的角色的一个不安标记移除。此能力不能被友好无视或绝对友好无视拒绝。',
        descriptionEn: 'Remove 1 Paranoia from another panicked character in the same location. Cannot be refused by Goodwill Refusal.',
      },
    ],
  },
  {
    id: 'henchman',
    nameZh: '手下',
    nameEn: 'Henchman',
    paranoiaLimit: 1,
    traits: ['adult', 'man'],
    initialLocations: ['hospital', 'shrine', 'city', 'school'],
    forbiddenLocations: [],
    requiresScriptStartLocation: false,
    requiresEntersOnLoop: false,
    requiresTurf: false,
    plotlessRoleOnly: false,
    abilities: [
      {
        id: 'henchman_choose_start_location',
        kind: 'passive',
        effectCode: 'henchman_choose_start_location_each_loop',
        descriptionZh: '这个角色的初始区域，每个轮回开始时都可以由剧作家任意变更。',
        descriptionEn: 'The Mastermind chooses this character\'s starting location at the start of each loop.',
      },
      {
        id: 'henchman_suppress_incidents',
        kind: 'active',
        goodwillRank: 3,
        effectCode: 'suppress_self_incidents_this_loop',
        descriptionZh: '这个轮回中，这个角色作为犯人的事件不会发生。',
        descriptionEn: 'For the rest of this loop, incidents with this character as culprit will not trigger.',
      },
    ],
  },
] as const;

export const CHARACTER_BY_ID: Readonly<Record<CharacterId, CharacterDef>> = Object.fromEntries(
  CHARACTERS.map((character) => [character.id, character]),
) as Record<CharacterId, CharacterDef>;

export function getCharacterById(id: CharacterId): CharacterDef {
  return CHARACTER_BY_ID[id];
}
