import { getTragedySetById, OFFICIAL_SCRIPTS } from '@tragedy-looper/content';
import type { PublicScriptInfo } from '@tragedy-looper/protocol';

export const publicScripts: readonly PublicScriptInfo[] = OFFICIAL_SCRIPTS.map((script) => ({
  id: script.id,
  number: script.number,
  titleZh: script.titleZh,
  titleEn: script.titleEn,
  tragedySetId: script.tragedySetId,
  defaultLoops: script.defaultLoops,
  daysPerLoop: script.daysPerLoop,
  recommendedLoops: script.recommendedLoops.map(({ loops, difficulty, labelZh }) => ({ loops, difficulty, labelZh })),
  publicRuleHints: [
    getTragedySetById(script.tragedySetId).allowFinalGuess ? '启用最终推理。' : '此剧集禁用最终推理。',
    ...script.specialRules.map((rule) => rule.descriptionZh),
  ],
}));
