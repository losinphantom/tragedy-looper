import type { IncidentId, LossKind } from '@tragedy-looper/shared';

/** 事件结算强类型效果码（供 packages/engine 精确分派） */
export type IncidentEffectCode =
  | 'murder_kill_other_in_culprit_location'
  | 'increasing_unease_add_paranoia_and_intrigue'
  | 'foul_evil_add_2_intrigue_to_shrine'
  | 'suicide_kill_culprit'
  | 'hospital_incident_massacre_or_protagonists'
  | 'faraway_murder_kill_intrigue_ge_2'
  | 'missing_person_move_culprit_and_intrigue'
  | 'spreading_transfer_2_goodwill'
  | 'butterfly_effect_place_any_token_in_location';

export interface IncidentDef {
  readonly id: IncidentId;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly effectCode: IncidentEffectCode;
  /** 剧作家结算本事件时是否必须选择目标角色/地点/指示物类型 */
  readonly requiresTargetSelection: boolean;
  /** 是否可能直接导致主角败北（如医院事件 ≥ 2 阴谋直接杀死主角） */
  readonly directLossKind?: LossKind;
  readonly descriptionZh: string;
  readonly descriptionEn: string;
}

/** 基础盒 9 个官方事件完整目录 */
export const INCIDENTS: readonly IncidentDef[] = [
  {
    id: 'murder',
    nameZh: '谋杀案',
    nameEn: 'Murder',
    effectCode: 'murder_kill_other_in_culprit_location',
    requiresTargetSelection: true,
    descriptionZh: '杀死与犯人处于同一区域的另一名存活角色。',
    descriptionEn: 'One other living character in the culprit\'s location dies.',
  },
  {
    id: 'increasing_unease',
    nameZh: '不安扩散',
    nameEn: 'Increasing Unease',
    effectCode: 'increasing_unease_add_paranoia_and_intrigue',
    requiresTargetSelection: true,
    descriptionZh: '在任意一名角色上放置 2 个不安标记，再在另一名角色上放置 1 个阴谋标记。',
    descriptionEn: 'Place 2 Paranoia on any character, then place 1 Intrigue on any other character.',
  },
  {
    id: 'foul_evil',
    nameZh: '邪气污染',
    nameEn: 'Foul Evil',
    effectCode: 'foul_evil_add_2_intrigue_to_shrine',
    requiresTargetSelection: false,
    descriptionZh: '在神社版图上放置 2 个阴谋标记。',
    descriptionEn: 'Place 2 Intrigue on the Shrine.',
  },
  {
    id: 'suicide',
    nameZh: '自杀',
    nameEn: 'Suicide',
    effectCode: 'suicide_kill_culprit',
    requiresTargetSelection: false,
    descriptionZh: '犯人死亡。',
    descriptionEn: 'The culprit dies.',
  },
  {
    id: 'hospital_incident',
    nameZh: '医院的事件',
    nameEn: 'Hospital Incident',
    effectCode: 'hospital_incident_massacre_or_protagonists',
    requiresTargetSelection: false,
    directLossKind: 'protagonists_killed',
    descriptionZh: '若医院有至少 1 个阴谋标记，医院内所有存活角色全部死亡；若医院有至少 2 个阴谋标记，医院内所有存活角色全部死亡且主角直接死亡（医院 0 阴谋时仍计作已发生但无效果）。',
    descriptionEn: 'If the Hospital has at least 1 Intrigue, all living characters in the Hospital die. If it has at least 2 Intrigue, all living characters in the Hospital die and the Protagonists also die.',
  },
  {
    id: 'faraway_murder',
    nameZh: '远距离杀人',
    nameEn: 'Faraway Murder',
    effectCode: 'faraway_murder_kill_intrigue_ge_2',
    requiresTargetSelection: true,
    descriptionZh: '选择场上任意一名拥有至少 2 个阴谋标记的存活角色使其死亡。',
    descriptionEn: 'One living character anywhere on the board with at least 2 Intrigue dies.',
  },
  {
    id: 'missing_person',
    nameZh: '行踪不明',
    nameEn: 'Missing Person',
    effectCode: 'missing_person_move_culprit_and_intrigue',
    requiresTargetSelection: true,
    descriptionZh: '将犯人移动到任意一个合法地点，并在该地点版图上放置 1 个阴谋标记。',
    descriptionEn: 'Move the culprit to any legal location, then place 1 Intrigue on that location.',
  },
  {
    id: 'spreading',
    nameZh: '流传',
    nameEn: 'Spreading',
    effectCode: 'spreading_transfer_2_goodwill',
    requiresTargetSelection: true,
    descriptionZh: '从一名角色上移除至多 2 个友好标记，再将被移除的等量友好标记放置到另一名角色上。',
    descriptionEn: 'Remove up to 2 Goodwill from any Character, then place those Goodwill on any other Character.',
  },
  {
    id: 'butterfly_effect',
    nameZh: '蝴蝶效应',
    nameEn: 'Butterfly Effect',
    effectCode: 'butterfly_effect_place_any_token_in_location',
    requiresTargetSelection: true,
    descriptionZh: '在犯人所在区域的任意一名角色上放置 1 个任意种类的标记（不安 / 友好 / 阴谋）。',
    descriptionEn: 'Place 1 counter of your choice (Paranoia, Goodwill, or Intrigue) on any character in the culprit\'s location.',
  },
] as const;

export const INCIDENT_BY_ID: Readonly<Record<IncidentId, IncidentDef>> = Object.fromEntries(
  INCIDENTS.map((incident) => [incident.id, incident]),
) as Record<IncidentId, IncidentDef>;

export function getIncidentById(id: IncidentId): IncidentDef {
  return INCIDENT_BY_ID[id];
}
