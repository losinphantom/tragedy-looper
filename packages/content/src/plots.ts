import type {
  AbilityTiming,
  CharacterTrait,
  LossKind,
  PlotId,
  RoleId,
} from '@tragedy-looper/shared';

/** 剧情规则强类型效果码（供 packages/engine 精确分派） */
export type PlotRuleEffectCode =
  | 'loss_if_brain_start_location_intrigue_ge_2'
  | 'loss_if_school_intrigue_ge_2'
  | 'loss_if_shrine_intrigue_ge_2'
  | 'loss_if_key_person_intrigue_ge_2'
  | 'loss_if_butterfly_effect_occurred'
  | 'loss_if_witch_start_location_intrigue_ge_2'
  | 'mastermind_place_1_intrigue_any_location'
  | 'paranoia_virus_convert_persons_to_serial_killer'
  | 'threads_of_fate_place_2_paranoia_on_prev_goodwill';

export interface PlotRoleRequirement {
  readonly roleId: RoleId;
  readonly min: number;
  readonly max: number;
  /** 角色特征硬约束（如 Sign with Me! 要求关键人物必须是少女 girl） */
  readonly requiredTrait?: CharacterTrait;
}

export interface PlotRuleDef {
  readonly id: string;
  readonly timing: AbilityTiming;
  readonly mandatory: boolean;
  readonly timesPerLoop?: number;
  readonly lossKind?: LossKind;
  /** 阈值型剧情参数（例如 Paranoia Virus 正式锁定阈值 >= 3，严格落实 R-07） */
  readonly paranoiaThreshold?: number;
  readonly effectCode: PlotRuleEffectCode;
  readonly descriptionZh: string;
  readonly descriptionEn: string;
}

export interface PlotDef {
  readonly id: PlotId;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly kind: 'main' | 'subplot';
  readonly requiredRoles: readonly PlotRoleRequirement[];
  readonly rules: readonly PlotRuleDef[];
}

/**
 * 基础盒去重 16 个主/支线剧情目录（7 主线 + 9 支线）。
 * 严格落实 DESIGN.md R-07：
 * - paranoia_virus: timing='always', mandatory=true, paranoiaThreshold=3（>= 3）
 * - an_unsettling_rumor: timing='mastermind_ability', mandatory=false, timesPerLoop=1
 * - threads_of_fate: timing='loop_start', mandatory=true
 */
export const PLOTS: readonly PlotDef[] = [
  // ==================== 主线剧情（7） ====================
  {
    id: 'murder_plan',
    nameZh: '杀人计划',
    nameEn: 'Murder Plan',
    kind: 'main',
    requiredRoles: [
      { roleId: 'key_person', min: 1, max: 1 },
      { roleId: 'killer', min: 1, max: 1 },
      { roleId: 'brain', min: 1, max: 1 },
    ],
    rules: [],
  },
  {
    id: 'light_of_the_avenger',
    nameZh: '复仇者之光',
    nameEn: 'Light of the Avenger',
    kind: 'main',
    requiredRoles: [{ roleId: 'brain', min: 1, max: 1 }],
    rules: [
      {
        id: 'light_of_the_avenger_loss',
        timing: 'loop_end',
        mandatory: true,
        lossKind: 'rule_loss',
        effectCode: 'loss_if_brain_start_location_intrigue_ge_2',
        descriptionZh: '轮回结束：若幕后黑手的初始地点有至少 2 个阴谋标记，主角本轮回败北。',
        descriptionEn: 'At Loop End: If the Brain\'s starting location has at least 2 Intrigue, the Protagonists lose.',
      },
    ],
  },
  {
    id: 'a_place_to_protect',
    nameZh: '必须守护之地',
    nameEn: 'A Place to Protect',
    kind: 'main',
    requiredRoles: [
      { roleId: 'key_person', min: 1, max: 1 },
      { roleId: 'cultist', min: 1, max: 1 },
    ],
    rules: [
      {
        id: 'a_place_to_protect_loss',
        timing: 'loop_end',
        mandatory: true,
        lossKind: 'rule_loss',
        effectCode: 'loss_if_school_intrigue_ge_2',
        descriptionZh: '轮回结束：若学校版图上有至少 2 个阴谋标记，主角本轮回败北。',
        descriptionEn: 'At Loop End: If the School has at least 2 Intrigue, the Protagonists lose.',
      },
    ],
  },
  {
    id: 'the_sealed_item',
    nameZh: '被封印之物',
    nameEn: 'The Sealed Item',
    kind: 'main',
    requiredRoles: [
      { roleId: 'brain', min: 1, max: 1 },
      { roleId: 'cultist', min: 1, max: 1 },
    ],
    rules: [
      {
        id: 'the_sealed_item_loss',
        timing: 'loop_end',
        mandatory: true,
        lossKind: 'rule_loss',
        effectCode: 'loss_if_shrine_intrigue_ge_2',
        descriptionZh: '轮回结束：若神社版图上有至少 2 个阴谋标记，主角本轮回败北。',
        descriptionEn: 'At Loop End: If the Shrine has at least 2 Intrigue, the Protagonists lose.',
      },
    ],
  },
  {
    id: 'sign_with_me',
    nameZh: '和我签订契约吧！',
    nameEn: 'Sign with Me!',
    kind: 'main',
    requiredRoles: [{ roleId: 'key_person', min: 1, max: 1, requiredTrait: 'girl' }],
    rules: [
      {
        id: 'sign_with_me_loss',
        timing: 'loop_end',
        mandatory: true,
        lossKind: 'rule_loss',
        effectCode: 'loss_if_key_person_intrigue_ge_2',
        descriptionZh: '轮回结束：若关键人物身上有至少 2 个阴谋标记，主角本轮回败北（剧本限制：关键人物须为少女）。',
        descriptionEn: 'At Loop End: If the Key Person (must be a Girl) has at least 2 Intrigue, the Protagonists lose.',
      },
    ],
  },
  {
    id: 'change_of_future',
    nameZh: '改变未来计划',
    nameEn: 'Change of Future',
    kind: 'main',
    requiredRoles: [
      { roleId: 'cultist', min: 1, max: 1 },
      { roleId: 'time_traveler', min: 1, max: 1 },
    ],
    rules: [
      {
        id: 'change_of_future_loss',
        timing: 'loop_end',
        mandatory: true,
        lossKind: 'rule_loss',
        effectCode: 'loss_if_butterfly_effect_occurred',
        descriptionZh: '轮回结束：若本轮回中曾发生「蝴蝶效应」事件，主角本轮回败北。',
        descriptionEn: 'At Loop End: If the Butterfly Effect incident occurred this loop, the Protagonists lose.',
      },
    ],
  },
  {
    id: 'giant_time_bomb',
    nameZh: '不明巨型定时炸弹X',
    nameEn: 'Giant Time Bomb',
    kind: 'main',
    requiredRoles: [{ roleId: 'witch', min: 1, max: 1 }],
    rules: [
      {
        id: 'giant_time_bomb_loss',
        timing: 'loop_end',
        mandatory: true,
        lossKind: 'rule_loss',
        effectCode: 'loss_if_witch_start_location_intrigue_ge_2',
        descriptionZh: '轮回结束：若女巫的初始地点有至少 2 个阴谋标记，主角本轮回败北。',
        descriptionEn: 'At Loop End: If the Witch\'s starting location has at least 2 Intrigue, the Protagonists lose.',
      },
    ],
  },

  // ==================== 支线剧情（9） ====================
  {
    id: 'shadow_of_the_ripper',
    nameZh: '开膛手之影',
    nameEn: 'Shadow of the Ripper',
    kind: 'subplot',
    requiredRoles: [
      { roleId: 'conspiracy_theorist', min: 1, max: 1 },
      { roleId: 'serial_killer', min: 1, max: 1 },
    ],
    rules: [],
  },
  {
    id: 'an_unsettling_rumor',
    nameZh: '不安的传闻',
    nameEn: 'An Unsettling Rumor',
    kind: 'subplot',
    requiredRoles: [{ roleId: 'conspiracy_theorist', min: 1, max: 1 }],
    rules: [
      {
        id: 'an_unsettling_rumor_place_intrigue',
        timing: 'mastermind_ability',
        mandatory: false,
        timesPerLoop: 1,
        effectCode: 'mastermind_place_1_intrigue_any_location',
        descriptionZh: '剧作家能力阶段（每轮回限 1 次，可选）：在任意一个区域版图上放置 1 个阴谋标记。',
        descriptionEn: 'Mastermind Ability (Once per loop, optional): You may place 1 Intrigue on any location.',
      },
    ],
  },
  {
    id: 'a_hideous_script',
    nameZh: '丑陋的剧本',
    nameEn: 'A Hideous Script',
    kind: 'subplot',
    requiredRoles: [
      { roleId: 'conspiracy_theorist', min: 1, max: 1 },
      { roleId: 'curmudgeon', min: 0, max: 2 },
      { roleId: 'friend', min: 1, max: 1 },
    ],
    rules: [],
  },
  {
    id: 'circle_of_friends',
    nameZh: '友情同好会',
    nameEn: 'Circle of Friends',
    kind: 'subplot',
    requiredRoles: [
      { roleId: 'friend', min: 2, max: 2 },
      { roleId: 'conspiracy_theorist', min: 1, max: 1 },
    ],
    rules: [],
  },
  {
    id: 'a_love_affair',
    nameZh: '恋爱风景',
    nameEn: 'A Love Affair',
    kind: 'subplot',
    requiredRoles: [
      { roleId: 'lover', min: 1, max: 1 },
      { roleId: 'loved_one', min: 1, max: 1 },
    ],
    rules: [],
  },
  {
    id: 'the_hidden_freak',
    nameZh: '潜藏的杀人魔',
    nameEn: 'The Hidden Freak',
    kind: 'subplot',
    requiredRoles: [
      { roleId: 'serial_killer', min: 1, max: 1 },
      { roleId: 'friend', min: 1, max: 1 },
    ],
    rules: [],
  },
  {
    id: 'paranoia_virus',
    nameZh: '病毒式妄想传播',
    nameEn: 'Paranoia Virus',
    kind: 'subplot',
    requiredRoles: [{ roleId: 'conspiracy_theorist', min: 1, max: 1 }],
    rules: [
      {
        id: 'paranoia_virus_convert_persons',
        timing: 'always',
        mandatory: true,
        paranoiaThreshold: 3,
        effectCode: 'paranoia_virus_convert_persons_to_serial_killer',
        descriptionZh: '常驻（强制）：所有拥有至少 3 个不安标记的路人实时转化为连环杀手；若同轮回内不安降至 3 以下亦立即恢复为路人；轮回重置与终盘推理前均恢复为路人。',
        descriptionEn: 'Always (Mandatory): All Persons with at least 3 Paranoia turn into Serial Killers while that condition holds (reverting immediately if Paranoia drops below 3, and before loop reset or Final Guess).',
      },
    ],
  },
  {
    id: 'threads_of_fate',
    nameZh: '因果之线',
    nameEn: 'Threads of Fate',
    kind: 'subplot',
    requiredRoles: [],
    rules: [
      {
        id: 'threads_of_fate_loop_start_paranoia',
        timing: 'loop_start',
        mandatory: true,
        effectCode: 'threads_of_fate_place_2_paranoia_on_prev_goodwill',
        descriptionZh: '轮回开始（强制）：给上一轮回结束时身上留有友好标记的所有角色（含尸体）各放置 2 个不安标记。',
        descriptionEn: 'At Loop Start (Mandatory): Place 2 Paranoia on every character (including corpses) who had Goodwill at the end of the previous loop.',
      },
    ],
  },
  {
    id: 'unknown_factor_x',
    nameZh: '随机因子X',
    nameEn: 'Unknown Factor X',
    kind: 'subplot',
    requiredRoles: [{ roleId: 'factor', min: 1, max: 1 }],
    rules: [],
  },
] as const;

export const PLOT_BY_ID: Readonly<Record<PlotId, PlotDef>> = Object.fromEntries(
  PLOTS.map((plot) => [plot.id, plot]),
) as Record<PlotId, PlotDef>;

export function getPlotById(id: PlotId): PlotDef {
  return PLOT_BY_ID[id];
}
