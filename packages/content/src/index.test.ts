import { describe, expect, it } from 'vitest';
import {
  ACTION_CARDS,
  ASSET_MANIFEST,
  CHARACTERS,
  INCIDENTS,
  OFFICIAL_SCRIPTS,
  PLOTS,
  ROLES,
  TRAGEDY_SETS,
  getActionCardById,
  getActionCardDefsByDeck,
  getActionCardsByDeck,
  getAssetsByCategory,
  getCardBackByDeck,
  getCharacterById,
  getIncidentById,
  getLocationBoardAsset,
  getPlotById,
  getRoleById,
  getScriptById,
  getScriptByNumber,
  getTragedySetById,
  validateScriptDefinition,
  validateStaticCatalog,
  type ScriptDef,
} from './index.js';

describe('packages/content 静态目录闭合性与资源 1:1 映射', () => {
  it('全目录通过 validateStaticCatalog，无任何缺失或引用漂移', () => {
    const result = validateStaticCatalog();
    expect(result.issues).toEqual([]);
    expect(result.valid).toBe(true);

    expect(CHARACTERS).toHaveLength(18);
    expect(ACTION_CARDS).toHaveLength(34);
    expect(ROLES).toHaveLength(14);
    expect(PLOTS).toHaveLength(16);
    expect(INCIDENTS).toHaveLength(9);
    expect(TRAGEDY_SETS).toHaveLength(2);
    expect(OFFICIAL_SCRIPTS).toHaveLength(10);
  });

  it('兼容保留 ASSET_MANIFEST 与原有素材查询接口（18 角色 / 34 行动牌 / 4 卡背 / 6 版图 / 12 Token）', () => {
    expect(ASSET_MANIFEST.stats.totalAssets).toBe(74);
    expect(getAssetsByCategory('character')).toHaveLength(18);
    expect(getAssetsByCategory('action_card')).toHaveLength(34);
    expect(getAssetsByCategory('card_back')).toHaveLength(4);
    expect(getAssetsByCategory('board')).toHaveLength(6);
    expect(getAssetsByCategory('token')).toHaveLength(12);

    expect(getActionCardsByDeck('mastermind')).toHaveLength(10);
    expect(getActionCardsByDeck('deck_0')).toHaveLength(8);
    expect(getActionCardsByDeck('deck_1')).toHaveLength(8);
    expect(getActionCardsByDeck('deck_2')).toHaveLength(8);

    expect(getCardBackByDeck('mastermind')?.publicPath).toBe('/assets/backs/mastermind.webp');
    expect(getCardBackByDeck('deck_0')?.publicPath).toBe('/assets/backs/deck_0_blue.webp');
    expect(getCardBackByDeck('deck_1')?.publicPath).toBe('/assets/backs/deck_1_orange.webp');
    expect(getCardBackByDeck('deck_2')?.publicPath).toBe('/assets/backs/deck_2_green.webp');

    expect(getLocationBoardAsset('hospital')?.publicPath).toBe('/assets/board/hospital.webp');
    expect(getLocationBoardAsset('shrine')?.publicPath).toBe('/assets/board/shrine.webp');
    expect(getLocationBoardAsset('city')?.publicPath).toBe('/assets/board/city.webp');
    expect(getLocationBoardAsset('school')?.publicPath).toBe('/assets/board/school.webp');

    expect(getActionCardDefsByDeck('mastermind')).toHaveLength(10);
    expect(getActionCardDefsByDeck('deck_0')).toHaveLength(8);
    expect(getActionCardDefsByDeck('deck_1')).toHaveLength(8);
    expect(getActionCardDefsByDeck('deck_2')).toHaveLength(8);
  });
});

describe('packages/content 18 名基础角色卡面逐项锁死（中文扫描卡面所见即所得）', () => {
  it('校验全部 18 名角色的不安上限、特征标签、初始地点与禁入地点', () => {
    const expectedSnapshot = [
      ['boy_student', 2, ['student', 'boy'], ['school'], []],
      ['girl_student', 3, ['student', 'girl'], ['school'], []],
      ['rich_mans_daughter', 1, ['student', 'girl'], ['school'], []],
      ['class_rep', 2, ['student', 'girl'], ['school'], []],
      ['mystery_boy', 3, ['student', 'boy'], ['school'], []],
      ['shrine_maiden', 2, ['student', 'girl'], ['shrine'], ['city']],
      ['alien', 2, ['girl'], ['shrine'], ['hospital']],
      ['godly_being', 3, ['man', 'woman'], ['shrine'], []],
      ['police_officer', 3, ['adult', 'man'], ['city'], []],
      ['office_worker', 2, ['adult', 'man'], ['city'], ['school']],
      ['informer', 3, ['adult', 'woman'], ['city'], []],
      ['pop_idol', 2, ['student', 'girl'], ['city'], []],
      ['journalist', 2, ['adult', 'man'], ['city'], []],
      ['boss', 4, ['adult', 'man'], ['city'], []],
      ['doctor', 2, ['adult', 'man'], ['hospital'], []],
      ['patient', 2, ['boy'], ['hospital'], ['shrine', 'city', 'school']],
      ['nurse', 3, ['adult', 'woman'], ['hospital'], []],
      ['henchman', 1, ['adult', 'man'], ['hospital', 'shrine', 'city', 'school'], []],
    ] as const;

    for (const [id, paranoiaLimit, traits, initialLocations, forbiddenLocations] of expectedSnapshot) {
      const char = getCharacterById(id);
      expect(char.paranoiaLimit).toBe(paranoiaLimit);
      expect(char.traits).toEqual(traits);
      expect(char.initialLocations).toEqual(initialLocations);
      expect(char.forbiddenLocations).toEqual(forbiddenLocations);
    }
  });

  it('校验全部关键角色好感心数、轮回限制、免疫拒绝与医生剧作家可用条件', () => {
    // 大小姐：3 心，限学校或都市
    const rmd = getCharacterById('rich_mans_daughter');
    expect(rmd.abilities).toHaveLength(1);
    expect(rmd.abilities[0]?.goodwillRank).toBe(3);
    expect(rmd.abilities[0]?.restrictedToLocations).toEqual(['school', 'city']);

    // 意外因素：剧外身份被动 + 第 2 轮回起 3 心自爆（不可被友好拒绝）
    const mysteryBoy = getCharacterById('mystery_boy');
    expect(mysteryBoy.plotlessRoleOnly).toBe(true);
    const mbActive = mysteryBoy.abilities.find((a) => a.kind === 'active');
    expect(mbActive?.goodwillRank).toBe(3);
    expect(mbActive?.minLoop).toBe(2);
    expect(mbActive?.immuneToGoodwillRefusal).toBe(true);

    // 神格：延迟入场 + 3 心 1/L 查凶 + 5 心去阴谋
    const godlyBeing = getCharacterById('godly_being');
    expect(godlyBeing.requiresEntersOnLoop).toBe(true);
    const gbActives = godlyBeing.abilities.filter((a) => a.kind === 'active');
    expect(gbActives.map((a) => [a.goodwillRank, a.timesPerLoop])).toEqual([
      [3, 1],
      [5, undefined],
    ]);

    // 医生：2 心能力（具友好拒绝且友好 >= 2 时剧作家可在剧作家能力阶段使用）+ 3 心解除患者禁入区
    const doctor = getCharacterById('doctor');
    expect(doctor.abilities[0]?.goodwillRank).toBe(2);
    expect(doctor.abilities[0]?.mastermindUsableCondition).toEqual({
      requiresGoodwillRefusal: true,
      minGoodwill: 2,
      timing: 'mastermind_ability',
    });
    expect(doctor.abilities[1]?.goodwillRank).toBe(3);
    expect(doctor.abilities[1]?.effectCode).toBe('revoke_patient_forbidden_locations');

    // 护士：2 心，免疫友好拒绝
    const nurse = getCharacterById('nurse');
    expect(nurse.abilities[0]?.goodwillRank).toBe(2);
    expect(nurse.abilities[0]?.immuneToGoodwillRefusal).toBe(true);

    // 入院患者：无能力
    expect(getCharacterById('patient').abilities).toHaveLength(0);

    // 大人物：要求领地 + 5 心 1/L
    const boss = getCharacterById('boss');
    expect(boss.requiresTurf).toBe(true);
    expect(boss.abilities.find((a) => a.kind === 'active')?.goodwillRank).toBe(5);
    expect(boss.abilities.find((a) => a.kind === 'active')?.timesPerLoop).toBe(1);

    // 手下：每轮任选起点被动 + 3 心压制自身事件
    const henchman = getCharacterById('henchman');
    expect(henchman.abilities.find((a) => a.kind === 'active')?.goodwillRank).toBe(3);

    // 核准目标「自身以外 vs 含自身」精确 effectCode 口径
    expect(getCharacterById('boy_student').abilities[0]?.effectCode).toBe(
      'remove_paranoia_other_student_same_location',
    );
    expect(getCharacterById('girl_student').abilities[0]?.effectCode).toBe(
      'remove_paranoia_other_student_same_location',
    );
    expect(getCharacterById('rich_mans_daughter').abilities[0]?.effectCode).toBe(
      'add_goodwill_character_same_location',
    );
    expect(getCharacterById('police_officer').abilities[1]?.effectCode).toBe(
      'place_guard_marker_same_location',
    );
    expect(getCharacterById('pop_idol').abilities.map((a) => a.effectCode)).toEqual([
      'remove_paranoia_other_character_same_location',
      'add_goodwill_other_character_same_location',
    ]);
    expect(getCharacterById('journalist').abilities.map((a) => a.effectCode)).toEqual([
      'add_paranoia_other_character_any_location',
      'add_intrigue_same_location_or_character',
    ]);
    expect(getCharacterById('boss').abilities[1]?.effectCode).toBe('reveal_other_role_in_turf');
    expect(getCharacterById('alien').abilities.map((a) => a.effectCode)).toEqual([
      'kill_other_character_same_location',
      'revive_corpse_same_location',
    ]);
    expect(getCharacterById('doctor').abilities[0]?.effectCode).toBe(
      'adjust_paranoia_other_character_same_location',
    );
    expect(getCharacterById('nurse').abilities[0]?.effectCode).toBe(
      'remove_paranoia_panicked_other_same_location',
    );
  });
});

describe('packages/content 行动牌、身份、剧情、事件与剧集规则锁死', () => {
  it('行动牌 4 阶优先级、每轮限一次与虚张声势落点属性准确', () => {
    expect(getActionCardById('deck0_forbid_movement').priority).toBe(1);
    expect(getActionCardById('mm_move_diagonal').priority).toBe(2);
    expect(getActionCardById('deck0_forbid_intrigue').priority).toBe(3);
    expect(getActionCardById('mm_forbid_goodwill').priority).toBe(3);
    expect(getActionCardById('mm_intrigue_plus_2').priority).toBe(4);

    // 仅阴谋类与阴谋禁止对地点生效，但所有牌都允许打在地点上虚张声势
    for (const card of ACTION_CARDS) {
      expect(card.legalTargets).toBe('any');
      expect(card.canTargetLocation).toBe(true);
      expect(card.canTargetCharacter).toBe(true);
      const isIntrigueCard =
        card.kind === 'intrigue_plus_1' ||
        card.kind === 'intrigue_plus_2' ||
        card.kind === 'forbid_intrigue';
      expect(card.hasEffectOnLocation).toBe(isIntrigueCard);
    }

    // 剧作家牌组仅阴谋+2 与斜向移动为每轮限一次
    const mmOncePerLoop = getActionCardDefsByDeck('mastermind')
      .filter((c) => c.oncePerLoop)
      .map((c) => c.id);
    expect(mmOncePerLoop).toEqual(['mm_intrigue_plus_2', 'mm_move_diagonal']);

    // 主角牌组每副仅不安-1、友好+2、移动禁止为每轮限一次
    for (const deckId of ['deck_0', 'deck_1', 'deck_2'] as const) {
      const onceKinds = getActionCardDefsByDeck(deckId)
        .filter((c) => c.oncePerLoop)
        .map((c) => c.kind);
      expect(onceKinds).toEqual(['paranoia_minus_1', 'goodwill_plus_2', 'forbid_movement']);
    }
  });

  it('严格落实 R-07：Paranoia Virus 阈值 >= 3 且 timing=always；An Unsettling Rumor timing=mastermind_ability', () => {
    const paranoiaVirus = getPlotById('paranoia_virus');
    expect(paranoiaVirus.rules).toHaveLength(1);
    expect(paranoiaVirus.rules[0]?.timing).toBe('always');
    expect(paranoiaVirus.rules[0]?.mandatory).toBe(true);
    expect(paranoiaVirus.rules[0]?.paranoiaThreshold).toBe(3);
    expect(paranoiaVirus.rules[0]?.descriptionZh).toContain('降至 3 以下亦立即恢复为路人');

    const unsettlingRumor = getPlotById('an_unsettling_rumor');
    expect(unsettlingRumor.rules).toHaveLength(1);
    expect(unsettlingRumor.rules[0]?.timing).toBe('mastermind_ability');
    expect(unsettlingRumor.rules[0]?.mandatory).toBe(false);
    expect(unsettlingRumor.rules[0]?.timesPerLoop).toBe(1);

    const threadsOfFate = getPlotById('threads_of_fate');
    expect(threadsOfFate.rules[0]?.timing).toBe('loop_start');
    expect(threadsOfFate.rules[0]?.mandatory).toBe(true);

    const signWithMe = getPlotById('sign_with_me');
    expect(signWithMe.requiredRoles[0]?.requiredTrait).toBe('girl');
  });

  it('身份上限、不死特性与友好拒绝等级准确', () => {
    expect(getRoleById('conspiracy_theorist').maxPerScript).toBe(1);
    expect(getRoleById('friend').maxPerScript).toBe(2);
    expect(getRoleById('time_traveler').immortal).toBe(true);
    expect(getRoleById('cultist').goodwillRefusal).toBe('mandatory');
    expect(getRoleById('witch').goodwillRefusal).toBe('mandatory');
    expect(getRoleById('brain').goodwillRefusal).toBe('optional');
    expect(getRoleById('killer').goodwillRefusal).toBe('optional');
    expect(getRoleById('curmudgeon').goodwillRefusal).toBe('optional');
    expect(getRoleById('factor').goodwillRefusal).toBe('optional');
  });

  it('剧集与事件配置完整', () => {
    const firstSteps = getTragedySetById('first_steps');
    expect(firstSteps.mainPlotCount).toBe(1);
    expect(firstSteps.subplotCount).toBe(1);
    expect(firstSteps.allowFinalGuess).toBe(false);
    expect(firstSteps.mainPlotIds).toHaveLength(3);
    expect(firstSteps.subplotIds).toHaveLength(3);
    expect(firstSteps.incidentIds).toHaveLength(7);

    const basicTragedy = getTragedySetById('basic_tragedy');
    expect(basicTragedy.mainPlotCount).toBe(1);
    expect(basicTragedy.subplotCount).toBe(2);
    expect(basicTragedy.allowFinalGuess).toBe(true);
    expect(basicTragedy.mainPlotIds).toHaveLength(5);
    expect(basicTragedy.subplotIds).toHaveLength(7);
    expect(basicTragedy.incidentIds).toHaveLength(9);

    const hospitalIncident = getIncidentById('hospital_incident');
    expect(hospitalIncident.directLossKind).toBe('protagonists_killed');
    expect(hospitalIncident.descriptionZh).toContain('医院内所有存活角色全部死亡且主角直接死亡');
    expect(hospitalIncident.descriptionEn).toContain(
      'all living characters in the Hospital die and the Protagonists also die',
    );

    const spreading = getIncidentById('spreading');
    expect(spreading.descriptionZh).toContain('移除至多 2 个友好标记');
    expect(spreading.descriptionZh).toContain('等量友好标记');
    expect(spreading.descriptionEn).toBe(
      'Remove up to 2 Goodwill from any Character, then place those Goodwill on any other Character.',
    );

    expect(getIncidentById('foul_evil').requiresTargetSelection).toBe(false);
    expect(getIncidentById('butterfly_effect').requiresTargetSelection).toBe(true);
  });
});

describe('packages/content 10 套官方剧本专项核验与校验拦截测试', () => {
  it('10 套官方剧本编号 1..10 连续且全部通过合法性校验', () => {
    expect(OFFICIAL_SCRIPTS.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (let num = 1; num <= 10; num += 1) {
      const script = getScriptByNumber(num);
      expect(script).toBeDefined();
      const validation = validateScriptDefinition(script!);
      expect(validation.issues).toEqual([]);
      expect(validation.valid).toBe(true);
    }
  });

  it('严格落实 R-11：剧本 #8《抗体携带者》informer 必须为 person，唯一误导者为大小姐', () => {
    const script8 = getScriptById('script_08_those_with_antibodies');
    const informer = script8.cast.find((c) => c.characterId === 'informer');
    const rmd = script8.cast.find((c) => c.characterId === 'rich_mans_daughter');
    const henchman = script8.cast.find((c) => c.characterId === 'henchman');
    const shrineMaiden = script8.cast.find((c) => c.characterId === 'shrine_maiden');

    expect(informer?.roleId).toBe('person');
    expect(rmd?.roleId).toBe('conspiracy_theorist');
    expect(shrineMaiden?.roleId).toBe('cultist');
    expect(henchman?.roleId).toBe('time_traveler');
    expect(script8.cast.filter((c) => c.roleId === 'conspiracy_theorist')).toHaveLength(1);
  });

  it('校验剧本 #1、#6、#7、#9、#10 关键实体卡面细节与特殊规则', () => {
    const script1 = getScriptById('script_01_first_script');
    expect(script1.defaultLoops).toBe(3);
    expect(script1.recommendedLoops).toEqual([
      { loops: 3, difficulty: 1, labelZh: '标准' },
      { loops: 2, difficulty: 6, labelZh: '高难' },
    ]);

    const script6 = getScriptById('script_06_the_future_of_the_gods');
    expect(script6.cast.find((c) => c.characterId === 'godly_being')?.entersOnLoop).toBe(3);

    const script7 = getScriptById('script_07_mirror_passcode');
    expect(script7.cast.find((c) => c.characterId === 'mystery_boy')?.roleId).toBe('cultist');

    const script9 = getScriptById('script_09_prologue');
    expect(script9.incidents[1]).toEqual({
      day: 4,
      incidentId: 'suicide',
      culpritId: 'girl_student',
    });

    const script10 = getScriptById('script_10_neverending_happy_and_sad_story');
    expect(script10.cast.find((c) => c.characterId === 'godly_being')?.entersOnLoop).toBe(4);
    expect(script10.cast.find((c) => c.characterId === 'boss')?.turf).toBe('school');
    expect(script10.cast.find((c) => c.characterId === 'mystery_boy')?.roleId).toBe('brain');
    expect(script10.incidents[3]).toEqual({
      day: 5,
      incidentId: 'butterfly_effect',
      culpritId: 'nurse',
    });
    expect(script10.specialRules).toHaveLength(1);
    expect(script10.specialRules[0]).toMatchObject({
      code: 'remove_action_card',
      cardId: 'mm_forbid_goodwill',
    });
  });

  it('validateScriptDefinition 能准确拦截各类非法剧本配置', () => {
    const script8 = getScriptById('script_08_those_with_antibodies');

    // 1. 复现旧开源数据笔误：两个 conspiracy_theorist → 必须拦截
    const brokenScript8: ScriptDef = {
      ...script8,
      cast: script8.cast.map((c) =>
        c.characterId === 'informer' ? { ...c, roleId: 'conspiracy_theorist' } : c,
      ),
    };
    const res8 = validateScriptDefinition(brokenScript8);
    expect(res8.valid).toBe(false);
    expect(res8.issues.some((i) => i.code === 'role_exceeds_max_per_script')).toBe(true);

    // 2. 同一天重复事件 + 犯人未出场
    const script1 = getScriptById('script_01_first_script');
    const brokenIncidents: ScriptDef = {
      ...script1,
      incidents: [
        { day: 2, incidentId: 'murder', culpritId: 'office_worker' },
        { day: 2, incidentId: 'suicide', culpritId: 'boss' },
      ],
    };
    const resInc = validateScriptDefinition(brokenIncidents);
    expect(resInc.valid).toBe(false);
    expect(resInc.issues.some((i) => i.code === 'duplicate_incident_day')).toBe(true);
    expect(resInc.issues.some((i) => i.code === 'culprit_not_in_cast')).toBe(true);

    // 3. Sign with Me! 关键人物不是少女（boy_student）
    const script3 = getScriptById('script_03_young_womens_battlefield');
    const brokenSign: ScriptDef = {
      ...script3,
      cast: script3.cast.map((c) => {
        if (c.characterId === 'boy_student') return { ...c, roleId: 'key_person' };
        if (c.characterId === 'shrine_maiden') return { ...c, roleId: 'person' };
        return c;
      }),
    };
    const resSign = validateScriptDefinition(brokenSign);
    expect(resSign.valid).toBe(false);
    expect(resSign.issues.some((i) => i.code === 'role_trait_constraint_violated')).toBe(true);

    // 4. 意外因素被分配为剧情内身份或路人
    const script7 = getScriptById('script_07_mirror_passcode');
    const brokenMysteryBoyInPlot: ScriptDef = {
      ...script7,
      cast: script7.cast.map((c) =>
        c.characterId === 'mystery_boy' ? { ...c, roleId: 'factor' } : c,
      ),
    };
    expect(
      validateScriptDefinition(brokenMysteryBoyInPlot).issues.some(
        (i) => i.code === 'mystery_boy_role_in_plots',
      ),
    ).toBe(true);

    const brokenMysteryBoyPerson: ScriptDef = {
      ...script7,
      cast: script7.cast.map((c) =>
        c.characterId === 'mystery_boy' ? { ...c, roleId: 'person' } : c,
      ),
    };
    expect(
      validateScriptDefinition(brokenMysteryBoyPerson).issues.some(
        (i) => i.code === 'mystery_boy_cannot_be_person',
      ),
    ).toBe(true);

    // 5. 同一角色兼任双重身份 + 支线数量不符
    const brokenDupChar: ScriptDef = {
      ...script3,
      subplotIds: ['a_love_affair'],
      cast: [...script3.cast, { characterId: 'boy_student', roleId: 'person' }],
    };
    const resDup = validateScriptDefinition(brokenDupChar);
    expect(resDup.valid).toBe(false);
    expect(resDup.issues.some((i) => i.code === 'duplicate_cast_character')).toBe(true);
    expect(resDup.issues.some((i) => i.code === 'subplot_count_mismatch')).toBe(true);

    // 6. 神格缺 entersOnLoop & 大人物缺 turf
    const script10 = getScriptById('script_10_neverending_happy_and_sad_story');
    const brokenMeta: ScriptDef = {
      ...script10,
      cast: script10.cast.map((c) => {
        if (c.characterId === 'godly_being') return { characterId: 'godly_being', roleId: 'witch' };
        if (c.characterId === 'boss') {
          return { characterId: 'boss', roleId: 'conspiracy_theorist' };
        }
        return c;
      }),
    };
    const resMeta = validateScriptDefinition(brokenMeta);
    expect(resMeta.valid).toBe(false);
    expect(resMeta.issues.some((i) => i.code === 'invalid_enters_on_loop')).toBe(true);
    expect(resMeta.issues.some((i) => i.code === 'missing_boss_turf')).toBe(true);

    // 7. 严格整数、minConfiguredLoops 上界、非延迟角色非法 entersOnLoop、非法 turf 与难度一致性校验
    const script6 = getScriptById('script_06_the_future_of_the_gods');
    const brokenNumbers: ScriptDef = {
      ...script6,
      daysPerLoop: 7.5,
      difficulty: 99,
      recommendedLoops: [
        { loops: 4, difficulty: 4, labelZh: '标准' },
        { loops: 2, difficulty: 6, labelZh: '低轮回档' },
        { loops: 0, difficulty: 8, labelZh: '非法零轮' },
      ],
      cast: script6.cast.map((c) => {
        // 神格 entersOnLoop: 3 > minConfiguredLoops(2)，在低轮回档永不入场
        if (c.characterId === 'boy_student') {
          return { ...c, entersOnLoop: 99 };
        }
        if (c.characterId === 'nurse') {
          return { ...c, turf: 'invalid_location' as never };
        }
        return c;
      }),
      incidents: [
        { day: 2.5, incidentId: 'suicide', culpritId: 'pop_idol' },
      ],
    };
    const resNumbers = validateScriptDefinition(brokenNumbers);
    expect(resNumbers.valid).toBe(false);
    expect(resNumbers.issues.some((i) => i.code === 'invalid_days_per_loop')).toBe(true);
    expect(resNumbers.issues.some((i) => i.code === 'invalid_recommended_loops')).toBe(true);
    expect(resNumbers.issues.some((i) => i.code === 'default_difficulty_mismatch')).toBe(true);
    expect(resNumbers.issues.filter((i) => i.code === 'invalid_enters_on_loop')).toHaveLength(2);
    expect(resNumbers.issues.some((i) => i.code === 'invalid_turf')).toBe(true);
    expect(resNumbers.issues.some((i) => i.code === 'incident_day_out_of_range')).toBe(true);
  });
});
