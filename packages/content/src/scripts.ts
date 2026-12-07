import type {
  ActionCardId,
  CharacterId,
  IncidentId,
  LocationId,
  PlotId,
  RoleId,
  ScriptId,
  TableTalkMode,
  TragedySetId,
} from '@tragedy-looper/shared';

export interface ScriptLoopOption {
  readonly loops: number;
  readonly difficulty: number;
  readonly labelZh: string;
}

export interface ScriptCastEntry {
  readonly characterId: CharacterId;
  readonly roleId: RoleId;
  /** 延迟入场轮回（仅神格等延迟入场角色使用） */
  readonly entersOnLoop?: number;
  /** 领地地点（大人物必选） */
  readonly turf?: LocationId;
  /** 覆盖默认初始地点（可选，用于自定义剧本或固定起始点变体） */
  readonly initialLocationOverride?: LocationId;
}

export interface ScriptIncidentEntry {
  readonly day: number;
  readonly incidentId: IncidentId;
  readonly culpritId: CharacterId;
}

/** 结构化特殊规则（供引擎直接生效，杜绝字符串解析） */
export type ScriptSpecialRule = {
  readonly code: 'remove_action_card';
  readonly cardId: ActionCardId;
  readonly descriptionZh: string;
  readonly descriptionEn: string;
};

export interface ScriptDef {
  readonly id: ScriptId;
  readonly number: number;
  readonly titleZh: string;
  readonly titleEn: string;
  readonly creator: string;
  readonly tragedySetId: TragedySetId;
  readonly recommendedLoops: readonly ScriptLoopOption[];
  readonly defaultLoops: number;
  readonly daysPerLoop: number;
  readonly difficulty: number;
  readonly recommendedTableTalk?: TableTalkMode;
  readonly mainPlotId: PlotId;
  readonly subplotIds: readonly PlotId[];
  readonly cast: readonly ScriptCastEntry[];
  readonly incidents: readonly ScriptIncidentEntry[];
  readonly specialRules: readonly ScriptSpecialRule[];
  readonly storyZh: string;
  readonly mastermindHintsZh: string;
}

/**
 * 基础盒 10 套官方剧本完整目录（#1–#2 First Steps，#3–#10 Basic Tragedy）。
 * 均已逐张交叉核验：
 * - 中文实体主角卡（公开信息表 6_第9页-79.PNG ~ 6_第10页-88.PNG）
 * - 中文实体脚本家卡（非公开信息表 6_第10页-89.PNG ~ 6_第11页-98.PNG）
 * - 官方英文剧作家手册（Tragedy_Looper_Masterbook.pdf p.17–29）
 * - 开源基础数据（scripts.jsonc）
 *
 * 重点定案：
 * - 剧本 #8：informer = 'person'，唯一 conspiracy_theorist = 'rich_mans_daughter'（R-11）。
 * - 剧本 #9：Day 4 自杀（女学生），与主角卡及官方英文手册一致（实体中文脚本家卡 6_第11页-98.PNG 单面误印为第 3 天）。
 * - 剧本 #10：Day 5 蝴蝶效应（护士）与「脚本家禁用友好禁止」，中文实体正反双面卡（6_第9页-80.PNG & 6_第10页-90.PNG）完全一致。
 */
export const OFFICIAL_SCRIPTS: readonly ScriptDef[] = [
  {
    id: 'script_01_first_script',
    number: 1,
    titleZh: '初来乍到',
    titleEn: 'The First Script',
    creator: 'BakaFire',
    tragedySetId: 'first_steps',
    recommendedLoops: [
      { loops: 3, difficulty: 1, labelZh: '标准' },
      { loops: 2, difficulty: 6, labelZh: '高难' },
    ],
    defaultLoops: 3,
    daysPerLoop: 4,
    difficulty: 1,
    mainPlotId: 'murder_plan',
    subplotIds: ['shadow_of_the_ripper'],
    cast: [
      { characterId: 'boy_student', roleId: 'person' },
      { characterId: 'girl_student', roleId: 'key_person' },
      { characterId: 'shrine_maiden', roleId: 'serial_killer' },
      { characterId: 'police_officer', roleId: 'conspiracy_theorist' },
      { characterId: 'office_worker', roleId: 'killer' },
      { characterId: 'doctor', roleId: 'brain' },
    ],
    incidents: [
      { day: 2, incidentId: 'murder', culpritId: 'office_worker' },
      { day: 3, incidentId: 'suicide', culpritId: 'girl_student' },
    ],
    specialRules: [],
    storyZh:
      '一名女学生意外知晓了某个不可告人的秘密，神秘组织派出杀手企图灭口。与此同时，镇上潜伏着冷血的连环杀手，本应维持秩序的刑警也深陷疑云之中。主角们能否在这场入门级惨剧中护住少女？',
    mastermindHintsZh:
      '核心目标是击杀关键人物「女学生」。第 1 轮首日可直接将女学生纵向移向神社，促成其与连环杀手（巫女）独处速杀；第 2 轮起若连环杀手暴露，则借助刑警（误导者）与医生（幕后黑手）分别推进第 2 天上班族谋杀案、第 3 天女学生自杀，或给女学生叠 2 阴谋由上班族击杀（注意：上班族禁入学校，须将女学生引出学校）；医生作为幕后黑手具有友好无视，若身上已有 ≥2 友好标记，剧作家还可在剧作家能力阶段主动发动其 2 心调不安能力。',
  },
  {
    id: 'script_02_prevailing_secrecy',
    number: 2,
    titleZh: '守护秘密',
    titleEn: 'Prevailing Secrecy',
    creator: 'BakaFire',
    tragedySetId: 'first_steps',
    recommendedLoops: [
      { loops: 4, difficulty: 1, labelZh: '标准' },
      { loops: 3, difficulty: 3, labelZh: '高难' },
    ],
    defaultLoops: 4,
    daysPerLoop: 5,
    difficulty: 1,
    mainPlotId: 'a_place_to_protect',
    subplotIds: ['an_unsettling_rumor'],
    cast: [
      { characterId: 'boy_student', roleId: 'cultist' },
      { characterId: 'girl_student', roleId: 'person' },
      { characterId: 'shrine_maiden', roleId: 'conspiracy_theorist' },
      { characterId: 'office_worker', roleId: 'person' },
      { characterId: 'doctor', roleId: 'key_person' },
      { characterId: 'patient', roleId: 'person' },
    ],
    incidents: [
      { day: 1, incidentId: 'increasing_unease', culpritId: 'shrine_maiden' },
      { day: 3, incidentId: 'hospital_incident', culpritId: 'boy_student' },
      { day: 5, incidentId: 'faraway_murder', culpritId: 'patient' },
    ],
    specialRules: [],
    storyZh:
      '神秘邪教开始暗中对学生洗脑企图掌控学校，唯一能解开精神控制的是医院里的精神科医生。察觉威胁的邪教计划在医院散播剧毒，将院内众人尽数抹杀。若学校彻底沦陷或医生遇害，邪教的阴谋便将得逞。',
    mastermindHintsZh:
      '核心战术是放大「医院的事件」威慑力：第 1 天给巫女叠不安并配合其误导者能力触发「不安扩散」，同时尽早对医院拍出「阴谋+2」威胁直接团灭主角，诱使主角后续频繁把「阴谋禁止」交在医院；随后用虚张声势掩护，借助男学生（邪教徒）无视学校阴谋禁止、支线「不安的传闻」每轮回一次的额外阴谋，以及第 5 天远距离杀人多线施压。',
  },
  {
    id: 'script_03_young_womens_battlefield',
    number: 3,
    titleZh: '少女们的战场',
    titleEn: "Young Women's Battlefield",
    creator: 'Gayusu',
    tragedySetId: 'basic_tragedy',
    recommendedLoops: [
      { loops: 4, difficulty: 2, labelZh: '标准' },
      { loops: 3, difficulty: 4, labelZh: '高难' },
    ],
    defaultLoops: 4,
    daysPerLoop: 6,
    difficulty: 2,
    mainPlotId: 'sign_with_me',
    subplotIds: ['a_love_affair', 'the_hidden_freak'],
    cast: [
      { characterId: 'boy_student', roleId: 'person' },
      { characterId: 'girl_student', roleId: 'friend' },
      { characterId: 'class_rep', roleId: 'loved_one' },
      { characterId: 'shrine_maiden', roleId: 'key_person' },
      { characterId: 'police_officer', roleId: 'person' },
      { characterId: 'office_worker', roleId: 'lover' },
      { characterId: 'informer', roleId: 'serial_killer' },
      { characterId: 'patient', roleId: 'person' },
      { characterId: 'nurse', roleId: 'person' },
    ],
    incidents: [
      { day: 3, incidentId: 'foul_evil', culpritId: 'office_worker' },
      { day: 4, incidentId: 'increasing_unease', culpritId: 'class_rep' },
      { day: 6, incidentId: 'suicide', culpritId: 'girl_student' },
    ],
    specialRules: [],
    storyZh:
      '三名少女站在命运的十字路口，未知的存在迫使她们作出残酷抉择——有人厌倦了扮演完美无瑕的模范生，有人凝视着挚友疲惫归家的背影。若无人介入，少女们的战场终将化作灾祸与哀伤。',
    mastermindHintsZh:
      '本剧本不存在拥有剧作家能力阶段主动技能的身份，应尽量掩饰这一点。第 1 轮给三名少女分散放阴谋并促成第 3 天「邪气污染」掩护主线「和我签订契约吧！」；第 2 轮起利用情报贩子（连环杀手）狙杀恋人（上班族）让病娇恋人（班长）瞬间暴走 6 不安，或直取关键人物巫女；终盘推理阶段务必隐藏挚友（女学生）身份。',
  },
  {
    id: 'script_04_lesser_of_two_evils',
    number: 4,
    titleZh: '两害相较取其轻',
    titleEn: 'Lesser of Two Evils',
    creator: 'GEnd',
    tragedySetId: 'basic_tragedy',
    recommendedLoops: [
      { loops: 4, difficulty: 3, labelZh: '标准' },
      { loops: 3, difficulty: 4, labelZh: '高难' },
    ],
    defaultLoops: 4,
    daysPerLoop: 7,
    difficulty: 3,
    mainPlotId: 'the_sealed_item',
    subplotIds: ['the_hidden_freak', 'unknown_factor_x'],
    cast: [
      { characterId: 'boy_student', roleId: 'person' },
      { characterId: 'girl_student', roleId: 'person' },
      { characterId: 'rich_mans_daughter', roleId: 'brain' },
      { characterId: 'shrine_maiden', roleId: 'friend' },
      { characterId: 'office_worker', roleId: 'serial_killer' },
      { characterId: 'informer', roleId: 'person' },
      { characterId: 'journalist', roleId: 'factor' },
      { characterId: 'patient', roleId: 'person' },
      { characterId: 'nurse', roleId: 'cultist' },
    ],
    incidents: [
      { day: 2, incidentId: 'increasing_unease', culpritId: 'rich_mans_daughter' },
      { day: 4, incidentId: 'missing_person', culpritId: 'nurse' },
      { day: 5, incidentId: 'missing_person', culpritId: 'boy_student' },
      { day: 7, incidentId: 'suicide', culpritId: 'journalist' },
    ],
    specialRules: [],
    storyZh:
      '崇拜禁忌存在的邪教距离解除神社封印仅一步之遥，手握人脉与财力的大小姐已不再掩饰野心。然而她算漏了一名孤独落魄的普通上班族——他暗藏的利刃正悄然逼近这场阴谋的核心。',
    mastermindHintsZh:
      '第 1 轮可直接积极发动大小姐（幕后黑手）能力，先在学校与都市各叠 2 阴谋激活媒体记者（因子）的误导者与关键人物双重能力，并顺势触发第 2 天不安扩散；第 2 轮起注意错开记者与上班族（连环杀手）以免因子过早被误杀，趁主角忙于防守学校与都市时伺机给神社叠 2 阴谋。终盘推理优先隐藏挚友（巫女）或邪教徒（护士）。',
  },
  {
    id: 'script_05_the_secret_that_was_kept',
    number: 5,
    titleZh: '被隐藏的秘密',
    titleEn: 'The Secret That Was Kept',
    creator: 'BakaFire',
    tragedySetId: 'basic_tragedy',
    recommendedLoops: [
      { loops: 4, difficulty: 3, labelZh: '标准' },
      { loops: 3, difficulty: 5, labelZh: '高难' },
    ],
    defaultLoops: 4,
    daysPerLoop: 7,
    difficulty: 3,
    mainPlotId: 'giant_time_bomb',
    subplotIds: ['threads_of_fate', 'circle_of_friends'],
    cast: [
      { characterId: 'rich_mans_daughter', roleId: 'witch' },
      { characterId: 'class_rep', roleId: 'person' },
      { characterId: 'shrine_maiden', roleId: 'person' },
      { characterId: 'alien', roleId: 'friend' },
      { characterId: 'office_worker', roleId: 'friend' },
      { characterId: 'informer', roleId: 'conspiracy_theorist' },
      { characterId: 'pop_idol', roleId: 'person' },
      { characterId: 'journalist', roleId: 'person' },
      { characterId: 'patient', roleId: 'person' },
    ],
    incidents: [
      { day: 2, incidentId: 'suicide', culpritId: 'rich_mans_daughter' },
      { day: 3, incidentId: 'missing_person', culpritId: 'office_worker' },
      { day: 4, incidentId: 'hospital_incident', culpritId: 'journalist' },
      { day: 6, incidentId: 'spreading', culpritId: 'shrine_maiden' },
      { day: 7, incidentId: 'foul_evil', culpritId: 'pop_idol' },
    ],
    specialRules: [],
    storyZh:
      '她是一名女巫。无论她是毁灭的元凶还是他人棋盘上的傀儡，这个秘密都必须被守住。接连爆发的事件与因果之线替她隐藏了巨型定时炸弹的真正位置——秘密就这样被永远埋藏，甚至连女巫自己也以性命替它缄口。',
    mastermindHintsZh:
      '每轮尽量促成大小姐（女巫）在第 2 天自杀，且在她自杀前阻断主角发动其 3 心友好能力（必要时交「友好禁止」），避免强制友好无视暴露炸弹起点在学校。借医院事件威胁迫使主角分散防御，用手牌悄悄把学校堆到 2 阴谋；因异世界人禁入医院、不会死于本剧本唯一的致死事件（医院的事件），终盘推理极易将其藏作最后防线。',
  },
  {
    id: 'script_06_the_future_of_the_gods',
    number: 6,
    titleZh: '诸神的未来',
    titleEn: 'The Future of the Gods',
    creator: 'Nightly Moonfire group',
    tragedySetId: 'basic_tragedy',
    recommendedLoops: [{ loops: 4, difficulty: 4, labelZh: '标准' }],
    defaultLoops: 4,
    daysPerLoop: 7,
    difficulty: 4,
    recommendedTableTalk: 'time_spiral_only',
    mainPlotId: 'change_of_future',
    subplotIds: ['the_hidden_freak', 'a_love_affair'],
    cast: [
      { characterId: 'boy_student', roleId: 'time_traveler' },
      { characterId: 'rich_mans_daughter', roleId: 'person' },
      { characterId: 'shrine_maiden', roleId: 'cultist' },
      { characterId: 'godly_being', roleId: 'loved_one', entersOnLoop: 3 },
      { characterId: 'police_officer', roleId: 'person' },
      { characterId: 'office_worker', roleId: 'serial_killer' },
      { characterId: 'pop_idol', roleId: 'lover' },
      { characterId: 'patient', roleId: 'person' },
      { characterId: 'nurse', roleId: 'friend' },
    ],
    incidents: [
      { day: 2, incidentId: 'suicide', culpritId: 'pop_idol' },
      { day: 4, incidentId: 'increasing_unease', culpritId: 'shrine_maiden' },
      { day: 5, incidentId: 'butterfly_effect', culpritId: 'police_officer' },
      { day: 7, incidentId: 'foul_evil', culpritId: 'patient' },
    ],
    specialRules: [],
    storyZh:
      '一名少年跨越时空从腐化的未来归来，只为改变这座城市本周的命运岔口。万众瞩目的超人气偶像之所以闪耀，源于神明深沉而偏执的宠爱——一旦神格降临，诸神编织的未来将再无转圜余地。',
    mastermindHintsZh:
      '强烈建议开启「仅限轮回间隙讨论」。前两轮长线经营，优先藏好时间旅行者（男学生）、挚友（护士）与主线「改变未来计划」；第 3 轮神格（病娇恋人）降临神社后，可配合第 2 天偶像（恋人）自杀触发 6 点不安再补 1 阴谋打出奇袭斩杀。终盘推理防线极难守住，宁可稳健隐匿关键身份也不要过早摊牌。',
  },
  {
    id: 'script_07_mirror_passcode',
    number: 7,
    titleZh: '镜子密码',
    titleEn: 'Mirror Passcode',
    creator: 'M. Hydromel',
    tragedySetId: 'basic_tragedy',
    recommendedLoops: [
      { loops: 4, difficulty: 4, labelZh: '标准' },
      { loops: 3, difficulty: 6, labelZh: '高难' },
    ],
    defaultLoops: 4,
    daysPerLoop: 7,
    difficulty: 4,
    mainPlotId: 'sign_with_me',
    subplotIds: ['unknown_factor_x', 'paranoia_virus'],
    cast: [
      { characterId: 'boy_student', roleId: 'person' },
      { characterId: 'girl_student', roleId: 'key_person' },
      { characterId: 'rich_mans_daughter', roleId: 'factor' },
      { characterId: 'mystery_boy', roleId: 'cultist' },
      { characterId: 'office_worker', roleId: 'person' },
      { characterId: 'informer', roleId: 'conspiracy_theorist' },
      { characterId: 'journalist', roleId: 'person' },
      { characterId: 'patient', roleId: 'person' },
      { characterId: 'nurse', roleId: 'person' },
    ],
    incidents: [
      { day: 3, incidentId: 'missing_person', culpritId: 'rich_mans_daughter' },
      { day: 4, incidentId: 'increasing_unease', culpritId: 'journalist' },
      { day: 5, incidentId: 'hospital_incident', culpritId: 'mystery_boy' },
      { day: 7, incidentId: 'murder', culpritId: 'boy_student' },
    ],
    specialRules: [],
    storyZh:
      '两名少女如同镜面表里背负相连的命运：任一人陨落世界便将崩塌，但唯有表侧少女能缔结救世契约。此时，来自镜面另一端、不属于任何既定剧情的意外因素携狂热邪念闯入，彻底搅乱了表里之界。',
    mastermindHintsZh:
      '核心目标是让主角至终无法分辨女学生（关键人物）与大小姐（因子）谁是真身。意外因素（邪教徒）首轮无法发动 3 心自爆（中文卡面第 2 轮回起方可使用），第 1 轮起手可主打学校阴谋+2、神社阴谋+1、医院虚张声势，配合邪教徒无视阴谋禁止迅速铺开局面；第 2 轮起重点在都市堆 2 阴谋激活因子，同时给两名少女同步施压，并留意防范病毒式妄想传播（≥3 不安）失控。',
  },
  {
    id: 'script_08_those_with_antibodies',
    number: 8,
    titleZh: '抗体携带者',
    titleEn: 'Those with Antibodies',
    creator: 'Satoshi Sawamura',
    tragedySetId: 'basic_tragedy',
    recommendedLoops: [
      { loops: 5, difficulty: 5, labelZh: '标准' },
      { loops: 4, difficulty: 6, labelZh: '高难' },
    ],
    defaultLoops: 5,
    daysPerLoop: 4,
    difficulty: 5,
    mainPlotId: 'change_of_future',
    subplotIds: ['threads_of_fate', 'paranoia_virus'],
    cast: [
      { characterId: 'girl_student', roleId: 'person' },
      { characterId: 'rich_mans_daughter', roleId: 'conspiracy_theorist' },
      { characterId: 'class_rep', roleId: 'person' },
      { characterId: 'shrine_maiden', roleId: 'cultist' },
      { characterId: 'police_officer', roleId: 'person' },
      { characterId: 'office_worker', roleId: 'person' },
      { characterId: 'informer', roleId: 'person' },
      { characterId: 'doctor', roleId: 'person' },
      { characterId: 'patient', roleId: 'person' },
      { characterId: 'henchman', roleId: 'time_traveler' },
    ],
    incidents: [
      { day: 1, incidentId: 'butterfly_effect', culpritId: 'rich_mans_daughter' },
      { day: 2, incidentId: 'foul_evil', culpritId: 'henchman' },
      { day: 3, incidentId: 'spreading', culpritId: 'doctor' },
      { day: 4, incidentId: 'missing_person', culpritId: 'police_officer' },
    ],
    specialRules: [],
    storyZh:
      '席卷全城的妄想病毒已成为无法逆转的未来，一只蝴蝶的振翅终将织就无人能逃的漩涡。既然未来无法改写，主角们唯一的生路便是在注定败北的轮回中逆向检验，找出真正拥有病毒「抗体」之人。',
    mastermindHintsZh:
      '这是一道非常规终盘推理谜题：只要剧作家不失误，几乎每一轮都必胜，主角唯一胜机在于终盘推理。建议每轮将手下（时间旅行者）起始地点选在学校；第 1 轮第 1 天对大小姐与手下各放「不安+1」、对女学生放「友好禁止」，借蝴蝶效应给大小姐放 1 友好，使后续每轮靠「因果之线」开局自动给大小姐叠 2 不安稳定触发第 1 天蝴蝶效应；后续用「不安-1」「不安禁止」干扰主角借「病毒式妄想传播」（≥3 不安变异）筛选路人的实验。',
  },
  {
    id: 'script_09_prologue',
    number: 9,
    titleZh: '序章',
    titleEn: 'Prologue',
    creator: 'BakaFire',
    tragedySetId: 'basic_tragedy',
    recommendedLoops: [
      { loops: 5, difficulty: 5, labelZh: '标准' },
      { loops: 4, difficulty: 7, labelZh: '高难' },
    ],
    defaultLoops: 5,
    daysPerLoop: 7,
    difficulty: 5,
    recommendedTableTalk: 'time_spiral_only',
    mainPlotId: 'murder_plan',
    subplotIds: ['circle_of_friends', 'a_love_affair'],
    cast: [
      { characterId: 'boy_student', roleId: 'lover' },
      { characterId: 'girl_student', roleId: 'loved_one' },
      { characterId: 'rich_mans_daughter', roleId: 'killer' },
      { characterId: 'shrine_maiden', roleId: 'key_person' },
      { characterId: 'police_officer', roleId: 'conspiracy_theorist' },
      { characterId: 'office_worker', roleId: 'person' },
      { characterId: 'informer', roleId: 'friend' },
      { characterId: 'doctor', roleId: 'brain' },
      { characterId: 'patient', roleId: 'friend' },
    ],
    incidents: [
      { day: 2, incidentId: 'increasing_unease', culpritId: 'office_worker' },
      { day: 4, incidentId: 'suicide', culpritId: 'girl_student' },
      { day: 5, incidentId: 'hospital_incident', culpritId: 'boy_student' },
      { day: 7, incidentId: 'murder', culpritId: 'police_officer' },
    ],
    specialRules: [],
    storyZh:
      '历经无数次惨剧轮回的洗礼，主角们终于踏入了最为凶险的一幕。此前的所有剧本都只是热身——全员几乎皆怀秘密，唯有在严苛的沉默博弈中识破全局，方能迎来序章的终结。',
    mastermindHintsZh:
      '推荐采用 4 轮且仅限轮回间隙讨论的高难配置。全员仅上班族一名路人；入院患者（挚友）被困医院，配合第 5 天医院的事件构成巨大威胁；男学生（恋人）与女学生（病娇恋人）把第 4 天自杀与第 5 天医院事件紧密咬合，给女学生叠不安配合 1 阴谋可直接威胁斩杀主角；医生（幕后黑手）在持有 ≥2 友好时还可在剧作家能力阶段主动发动 2 心调不安能力，灵活组合多线致胜。',
  },
  {
    id: 'script_10_neverending_happy_and_sad_story',
    number: 10,
    titleZh: '无尽的快乐和悲伤故事',
    titleEn: 'Neverending Happy & Sad Story',
    creator: 'BF + 3G',
    tragedySetId: 'basic_tragedy',
    recommendedLoops: [{ loops: 4, difficulty: 8, labelZh: '标准' }],
    defaultLoops: 4,
    daysPerLoop: 6,
    difficulty: 8,
    mainPlotId: 'giant_time_bomb',
    subplotIds: ['an_unsettling_rumor', 'a_love_affair'],
    cast: [
      { characterId: 'girl_student', roleId: 'person' },
      { characterId: 'rich_mans_daughter', roleId: 'loved_one' },
      { characterId: 'class_rep', roleId: 'person' },
      { characterId: 'mystery_boy', roleId: 'brain' },
      { characterId: 'alien', roleId: 'person' },
      { characterId: 'godly_being', roleId: 'witch', entersOnLoop: 4 },
      { characterId: 'office_worker', roleId: 'person' },
      { characterId: 'pop_idol', roleId: 'person' },
      { characterId: 'boss', roleId: 'conspiracy_theorist', turf: 'school' },
      { characterId: 'patient', roleId: 'lover' },
      { characterId: 'nurse', roleId: 'person' },
    ],
    incidents: [
      { day: 2, incidentId: 'butterfly_effect', culpritId: 'class_rep' },
      { day: 3, incidentId: 'increasing_unease', culpritId: 'alien' },
      { day: 4, incidentId: 'missing_person', culpritId: 'office_worker' },
      { day: 5, incidentId: 'butterfly_effect', culpritId: 'nurse' },
      { day: 6, incidentId: 'missing_person', culpritId: 'patient' },
    ],
    specialRules: [
      {
        code: 'remove_action_card',
        cardId: 'mm_forbid_goodwill',
        descriptionZh: '剧作家从手牌中移除「友好禁止」，本局所有轮回均不可使用。',
        descriptionEn: 'Mastermind removes "Forbid Goodwill" from hand; it cannot be used in any loop.',
      },
    ],
    storyZh:
      '无限可能的世界、无限数量的故事与剧本，在剧作家们的狂笑哀嚎与主角们的希望绝望中不断碰撞坍缩。当所有可能性融为一体，这场充斥疯狂与奇迹的永无止境惨剧正式拉开帷幕。',
    mastermindHintsZh:
      '基础盒最高难度的终极疯狂剧本：剧作家全程禁用「友好禁止」。第 1 轮第 1 天起便要主动动用大人物（领地学校，误导者）与意外因素（剧外身份：幕后黑手）能力，并触发蝴蝶效应制造「改变未来计划」假象；神社务必叠满 2 阴谋（主线巨型定时炸弹位于第 4 轮才登场的女巫神格起点神社），同时给医院与多名少女分散放阴谋掩护；前两轮可用大小姐（病娇恋人）抢下胜利迫使主角分心，撑到第 4 轮神格降临令主角陷入绝望。',
  },
] as const;

// 未引用剧本索引的前端可移除整个初始化表达式，避免把机密目录打进公开资源。
export const SCRIPT_BY_ID: Readonly<Record<ScriptId, ScriptDef>> = /* @__PURE__ */ (() =>
  Object.fromEntries(OFFICIAL_SCRIPTS.map((script) => [script.id, script])) as Record<ScriptId, ScriptDef>
)();

export function getScriptById(id: ScriptId): ScriptDef {
  return SCRIPT_BY_ID[id];
}

export function getScriptByNumber(number: number): ScriptDef | undefined {
  return OFFICIAL_SCRIPTS.find((script) => script.number === number);
}
