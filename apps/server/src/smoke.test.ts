import { describe, expect, it } from 'vitest';
import { createInitialMatchState, projectView, reduce } from '@tragedy-looper/engine';
import {
  PROTOCOL_VERSION,
  parseClientMessage,
  serializeServerMessage,
} from '@tragedy-looper/protocol';

describe('Phase 0 引擎与联机协议集成冒烟测试', () => {
  it('将 engine 裁剪视图封装为 protocol 下行消息时绝不泄露剧作家秘密', () => {
    const state = createInitialMatchState({
      matchId: 'smoke-room',
      mode: 'auto',
      playerCount: 4,
      secretScenario: {
        scriptId: 'first_script',
        mainPlotId: 'murder_plan',
        subplotIds: ['shadow_of_the_ripper'],
        hiddenRolesByCharacter: {
          girl_student: 'key_person',
          shrine_maiden: 'serial_killer',
        },
        incidentCulpritsByDay: { 2: 'office_worker' },
      },
      maxLoops: 3,
      daysPerLoop: 4,
    });

    const { nextState } = reduce(state, {
      type: 'toggle_gm_override',
      actorSeat: 'mastermind',
      enabled: true,
    });

    const heroView = projectView(nextState, 'protagonist_1');
    const wirePayload = serializeServerMessage({
      type: 'match_snapshot',
      protocolVersion: PROTOCOL_VERSION,
      roomId: nextState.matchId,
      viewerSeat: 'protagonist_1',
      revision: 1,
      view: heroView,
      legalActions: heroView.legalActions,
    });

    expect(wirePayload).not.toContain('murder_plan');
    expect(wirePayload).not.toContain('serial_killer');
    expect(wirePayload).not.toContain('office_worker');

    const clientPing = parseClientMessage(JSON.stringify({ type: 'ping', clientTimeMs: 42 }));
    expect(clientPing).toEqual({ type: 'ping', clientTimeMs: 42 });
  });
});
