import { describe, expect, it } from 'vitest';
import {
  createInitialMatchState,
  getLegalActions,
  projectView,
  reduce,
} from './index.js';

describe('Phase 0 纯引擎内核冒烟测试', () => {
  const baseSecret = {
    scriptId: 'first_script',
    mainPlotId: 'murder_plan',
    subplotIds: ['shadow_of_the_ripper'],
    hiddenRolesByCharacter: {
      girl_student: 'key_person',
      shrine_maiden: 'serial_killer',
      office_worker: 'killer',
    },
    incidentCulpritsByDay: {
      2: 'office_worker',
      3: 'girl_student',
    },
  };

  it('3 人局按原书 p.41 规则将 2 副主角牌组分配给领袖、1 副分配给另一名主角', () => {
    const state = createInitialMatchState({
      matchId: 'room-001',
      mode: 'auto',
      playerCount: 3,
      secretScenario: baseSecret,
      maxLoops: 3,
      daysPerLoop: 4,
    });

    expect(state.dayState.deckOwnership).toEqual({
      mastermind: 'mastermind',
      deck_0: 'protagonist_1',
      deck_1: 'protagonist_1',
      deck_2: 'protagonist_2',
    });
    expect(getLegalActions(state, 'mastermind')).toContain('toggle_gm_override');
    expect(getLegalActions(state, 'spectator')).toEqual([]);
  });

  it('projectView 严格阻断机密剧本与私有日志泄露，且 GM Override 记入审计日志', () => {
    const state = createInitialMatchState({
      matchId: 'room-002',
      mode: 'auto',
      playerCount: 4,
      secretScenario: baseSecret,
      maxLoops: 3,
      daysPerLoop: 4,
    });

    const { nextState, events } = reduce(state, {
      type: 'toggle_gm_override',
      actorSeat: 'mastermind',
      enabled: true,
    });

    expect(events).toHaveLength(1);
    expect(events[0]?.kind).toBe('gm_override');

    const mmView = projectView(nextState, 'mastermind');
    const heroView = projectView(nextState, 'protagonist_1');
    const spectatorView = projectView(nextState, 'spectator');

    expect(mmView.secretScenario?.mainPlotId).toBe('murder_plan');
    expect('secretScenario' in heroView).toBe(false);
    expect('secretScenario' in spectatorView).toBe(false);
  });
});
