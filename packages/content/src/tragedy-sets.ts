import type {
  IncidentId,
  PlotId,
  RoleId,
  TragedySetId,
} from '@tragedy-looper/shared';

export interface TragedySetDef {
  readonly id: TragedySetId;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly mainPlotCount: number;
  readonly subplotCount: number;
  readonly allowFinalGuess: boolean;
  readonly mainPlotIds: readonly PlotId[];
  readonly subplotIds: readonly PlotId[];
  /** 本剧集下合法可用的全部身份 ID（含路人 person） */
  readonly roleIds: readonly RoleId[];
  readonly incidentIds: readonly IncidentId[];
}

/** 基础盒 2 套官方剧集插件（First Steps + Basic Tragedy） */
export const TRAGEDY_SETS: readonly TragedySetDef[] = [
  {
    id: 'first_steps',
    nameZh: '初阶悲剧',
    nameEn: 'First Steps',
    mainPlotCount: 1,
    subplotCount: 1,
    allowFinalGuess: false,
    mainPlotIds: ['murder_plan', 'light_of_the_avenger', 'a_place_to_protect'],
    subplotIds: ['shadow_of_the_ripper', 'an_unsettling_rumor', 'a_hideous_script'],
    roleIds: [
      'person',
      'key_person',
      'killer',
      'brain',
      'cultist',
      'serial_killer',
      'conspiracy_theorist',
      'curmudgeon',
      'friend',
    ],
    incidentIds: [
      'murder',
      'increasing_unease',
      'suicide',
      'hospital_incident',
      'faraway_murder',
      'missing_person',
      'spreading',
    ],
  },
  {
    id: 'basic_tragedy',
    nameZh: '基础悲剧',
    nameEn: 'Basic Tragedy',
    mainPlotCount: 1,
    subplotCount: 2,
    allowFinalGuess: true,
    mainPlotIds: [
      'murder_plan',
      'the_sealed_item',
      'sign_with_me',
      'change_of_future',
      'giant_time_bomb',
    ],
    subplotIds: [
      'circle_of_friends',
      'a_love_affair',
      'the_hidden_freak',
      'an_unsettling_rumor',
      'paranoia_virus',
      'threads_of_fate',
      'unknown_factor_x',
    ],
    roleIds: [
      'person',
      'key_person',
      'killer',
      'brain',
      'cultist',
      'serial_killer',
      'conspiracy_theorist',
      'friend',
      'time_traveler',
      'witch',
      'lover',
      'loved_one',
      'factor',
    ],
    incidentIds: [
      'murder',
      'increasing_unease',
      'foul_evil',
      'suicide',
      'hospital_incident',
      'faraway_murder',
      'missing_person',
      'spreading',
      'butterfly_effect',
    ],
  },
] as const;

export const TRAGEDY_SET_BY_ID: Readonly<Record<TragedySetId, TragedySetDef>> =
  Object.fromEntries(TRAGEDY_SETS.map((set) => [set.id, set])) as Record<
    TragedySetId,
    TragedySetDef
  >;

export function getTragedySetById(id: TragedySetId): TragedySetDef {
  return TRAGEDY_SET_BY_ID[id];
}
