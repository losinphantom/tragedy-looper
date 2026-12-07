import { PROTAGONIST_DECK_IDS, type ProtagonistSeatId, type ViewerSeatId } from '@tragedy-looper/shared';
import { getTragedySetDef } from './catalog.js';
import { getActiveProtagonistSeats, getAvailableCardsForDeck, getDecksOwnedBySeat } from './helpers.js';
import type { EngineAction, EngineMatchState, LegalActionDescriptor } from './types.js';

// ============================================================================
// 合法动作查询（兼容 Phase 0 字符串数组接口，并导出带元数据的描述符接口供 AI/UI 使用）
// ============================================================================

export function getDetailedLegalActions(
  state: EngineMatchState,
  seat: ViewerSeatId,
): readonly LegalActionDescriptor[] {
  if (seat === 'spectator') {
    return [];
  }

  // 非当前人数局内激活的主角座位无合法动作
  if (seat !== 'mastermind' && !getActiveProtagonistSeats(state.playerCount).includes(seat)) {
    return [];
  }

  const actions: LegalActionDescriptor[] = [];
  const pushUnique = (desc: LegalActionDescriptor): void => {
    if (!actions.some((a) => a.type === desc.type)) {
      actions.push(desc);
    }
  };

  // 剧作家通用控制（GM Override 与安全撤销）
  if (seat === 'mastermind') {
    pushUnique({
      type: 'toggle_gm_override',
      descriptionZh: state.gmOverrideEnabled ? '关闭 GM 手动修正模式' : '开启 GM 手动修正模式',
    });
    if (state.gmOverrideEnabled) {
      pushUnique({ type: 'gm_override_move_character', descriptionZh: 'GM修正：调整角色位置' });
      pushUnique({ type: 'gm_override_adjust_token', descriptionZh: 'GM修正：调整角色或地点指示物' });
      pushUnique({ type: 'gm_override_set_character_alive', descriptionZh: 'GM修正：调整角色生死状态' });
      pushUnique({ type: 'gm_override_set_marker', descriptionZh: 'GM修正：调整角色特殊标记' });
      pushUnique({ type: 'gm_override_announce', descriptionZh: 'GM修正：发布修正播报' });
    }
    if ((state.mode === 'manual' || state.gmOverrideEnabled) && state.undoStack.length > 0) {
      pushUnique({
        type: 'undo',
        descriptionZh: '一键撤销上一步手动/修正操作',
        metadata: { undoDepth: state.undoStack.length },
      });
    }
  }

  // 终局态不再允许业务流转动作
  if (state.loopState.status === 'protagonists_win' || state.loopState.status === 'mastermind_win') {
    return actions;
  }

  // 轮回间隙 Time Spiral
  if (state.loopState.status === 'time_spiral') {
    if (seat !== 'mastermind') {
      pushUnique({ type: 'start_next_loop', descriptionZh: '进入下一轮回' });
      if (getTragedySetDef(state.secretScenario.tragedySetId).allowFinalGuess) {
        pushUnique({ type: 'enter_final_guess', descriptionZh: '放弃剩余轮回，直接进入最终推理' });
      }
    } else if (state.mode === 'manual') {
      pushUnique({ type: 'start_next_loop', descriptionZh: '手动开启下一轮回' });
    }
    return actions;
  }

  // 最终推理 Final Guess
  if (state.loopState.status === 'final_guess') {
    if (seat !== 'mastermind') {
      pushUnique({ type: 'submit_final_guess_character', descriptionZh: '逐人指认角色隐藏身份' });
      pushUnique({ type: 'submit_final_guess', descriptionZh: '批量提交全员身份推理' });
    }
    return actions;
  }

  // Manual 轻量人工主持模式
  if (state.mode === 'manual') {
    if (seat === 'mastermind') {
      if (getAvailableCardsForDeck(state, 'mastermind').length > 0) {
        pushUnique({ type: 'place_card', descriptionZh: '暗置剧作家行动牌' });
      }
      if (state.dayState.placedCards.length > 0) {
        pushUnique({ type: 'unplace_card', descriptionZh: '撤回暗置行动牌' });
        pushUnique({ type: 'manual_reveal_cards', descriptionZh: '统一翻开桌面行动牌' });
        pushUnique({ type: 'manual_clear_cards', descriptionZh: '收回桌面行动牌' });
      }
      pushUnique({ type: 'manual_move_character', descriptionZh: '拖拽移动角色' });
      pushUnique({ type: 'manual_adjust_token', descriptionZh: '调整角色或地点指示物' });
      pushUnique({ type: 'manual_set_character_alive', descriptionZh: '设置角色存活或尸体横置' });
      pushUnique({ type: 'manual_set_character_marker', descriptionZh: '设置守护/解禁/压制标记' });
      pushUnique({ type: 'manual_set_phase', descriptionZh: '切换阶段、天数或领袖' });
      pushUnique({ type: 'manual_set_incident_outcome', descriptionZh: '记录事件日三态结果' });
      pushUnique({ type: 'manual_reveal_info', descriptionZh: '公开身份、支线或事件犯人' });
      pushUnique({ type: 'manual_end_loop', descriptionZh: '宣告本轮回胜负结果' });
      pushUnique({ type: 'manual_log', descriptionZh: '记录公开或私密日志' });
    } else {
      const ownedDecks = getDecksOwnedBySeat(state.dayState, seat);
      const hasCard = ownedDecks.some((d) => getAvailableCardsForDeck(state, d).length > 0);
      if (hasCard) {
        pushUnique({ type: 'place_card', descriptionZh: '暗置己方主角行动牌' });
      }
      const hasPlacedOwn = state.dayState.placedCards.some(
        (s) => state.dayState.deckOwnership[s.ownerDeckId] === seat && !s.faceUp,
      );
      if (hasPlacedOwn) {
        pushUnique({ type: 'unplace_card', descriptionZh: '撤回己方暗置行动牌' });
      }
    }
    return actions;
  }

  // Auto 全自动模式：先检查阻塞性待决状态 PendingDecision
  const pending = state.dayState.pendingDecision;
  if (pending) {
    if (pending.actorSeat !== seat) {
      return actions;
    }
    switch (pending.kind) {
      case 'choose_henchman_location':
        pushUnique({
          type: 'choose_henchman_location',
          descriptionZh: '选择「手下」本轮回的初始地点',
          metadata: { allowedLocations: pending.allowedLocations },
        });
        break;
      case 'cultist_ignore_forbid_intrigue':
        pushUnique({
          type: 'resolve_cultist_forbid_intrigue',
          descriptionZh: '决定是否发动邪教徒能力忽略阴谋禁止',
        });
        break;
      case 'resolve_goodwill_refusal':
        pushUnique({
          type: 'respond_goodwill_refusal',
          descriptionZh: '裁定好感能力是否生效',
          metadata: { canAccept: pending.canAccept, canRefuse: pending.canRefuse },
        });
        break;
      case 'informer_reveal_subplot':
        pushUnique({
          type: 'informer_select_subplot',
          descriptionZh: '选择 1 条其他生效支线公开给主角',
          metadata: { candidateSubplotIds: pending.candidateSubplotIds },
        });
        break;
      case 'resolve_incident_choice':
        pushUnique({
          type: 'resolve_incident_choice',
          descriptionZh: '选择事件结算目标',
          metadata: { incidentId: pending.incidentId },
        });
        break;
      case 'transfer_deck_to_next_leader':
        pushUnique({
          type: 'transfer_deck_to_next_leader',
          descriptionZh: '3 人局移交 1 副牌组给下一任领袖',
          metadata: { transferableDeckIds: pending.transferableDeckIds },
        });
        break;
      case 'choose_serial_killer_order':
        pushUnique({
          type: 'choose_serial_killer_order',
          descriptionZh: '决定多名连环杀手强制击杀的结算顺序',
          metadata: { candidateSerialKillers: pending.candidateSerialKillers },
        });
        break;
      case 'resolve_day_end_optional':
        pushUnique({
          type: 'resolve_day_end_ability',
          descriptionZh: '决定是否发动夜间可选致命/败北能力',
          metadata: { options: pending.options },
        });
        break;
    }
    return actions;
  }

  // 无阻塞决策时，按当前每日阶段给出合法动作
  const phase = state.dayState.phase;
  if (phase === 'mastermind_play' && seat === 'mastermind') {
    pushUnique({
      type: 'place_card',
      descriptionZh: '暗置剧作家行动牌',
      metadata: { availableCardIds: getAvailableCardsForDeck(state, 'mastermind') },
    });
    if (state.dayState.placedCards.some((s) => s.ownerDeckId === 'mastermind' && !s.faceUp)) {
      pushUnique({ type: 'unplace_card', descriptionZh: '撤回已暗置的剧作家行动牌' });
    }
  } else if (phase === 'protagonists_play' && seat !== 'mastermind') {
    if (state.dayState.activeProtagonistTurnSeat === seat) {
      const placedDecks = new Set(state.dayState.placedCards.map((s) => s.ownerDeckId));
      const availableDecks = getDecksOwnedBySeat(state.dayState, seat as ProtagonistSeatId).filter(
        (d) => !placedDecks.has(d) && getAvailableCardsForDeck(state, d).length > 0,
      );
      if (availableDecks.length > 0) {
        pushUnique({
          type: 'place_card',
          descriptionZh: '暗置己方主角牌组行动牌',
          metadata: { availableDecks },
        });
      }
      if (
        state.dayState.placedCards.some(
          (s) =>
            PROTAGONIST_DECK_IDS.includes(s.ownerDeckId as (typeof PROTAGONIST_DECK_IDS)[number]) &&
            state.dayState.deckOwnership[s.ownerDeckId] === seat &&
            !s.faceUp,
        )
      ) {
        pushUnique({ type: 'unplace_card', descriptionZh: '撤回己方刚暗置的行动牌' });
      }
    }
  } else if (phase === 'mastermind_abilities' && seat === 'mastermind') {
    pushUnique({ type: 'use_mastermind_ability', descriptionZh: '发动剧作家能力阶段可用能力' });
    pushUnique({ type: 'end_mastermind_abilities', descriptionZh: '结束剧作家能力阶段' });
  } else if (phase === 'goodwill_abilities' && seat === state.dayState.leaderSeat) {
    pushUnique({ type: 'request_goodwill_ability', descriptionZh: '发动存活角色的好感能力' });
    pushUnique({ type: 'end_goodwill_abilities', descriptionZh: '结束好感能力阶段，进入事件阶段' });
  }

  return actions;
}

/** 兼容 Phase 0 的合法动作类型列表入口 */
export function getLegalActions(
  state: EngineMatchState,
  seat: ViewerSeatId,
): readonly EngineAction['type'][] {
  return getDetailedLegalActions(state, seat).map((d) => d.type);
}
