import {
  PROTAGONIST_DECK_IDS,
  type DeckId,
  type PlayerCount,
  type PlayerSeatId,
  type ProtagonistDeckId,
  type ProtagonistSeatId,
} from './enums.js';

/** 根据对局人数返回有效的主角座位列表（顺时针轮转序） */
export function getActiveProtagonistSeats(
  playerCount: PlayerCount,
): readonly ProtagonistSeatId[] {
  if (playerCount === 2) {
    return ['protagonist_1'];
  }
  if (playerCount === 3) {
    return ['protagonist_1', 'protagonist_2'];
  }
  return ['protagonist_1', 'protagonist_2', 'protagonist_3'];
}

/** 计算每日步骤 8「切换领袖」后的下一任领袖座位 */
export function getNextLeaderSeat(
  playerCount: PlayerCount,
  currentLeader: ProtagonistSeatId,
): ProtagonistSeatId {
  const activeSeats = getActiveProtagonistSeats(playerCount);
  const currentIndex = activeSeats.indexOf(currentLeader);
  if (currentIndex === -1) {
    throw new RangeError(
      `${playerCount} 人局不存在主角座位 ${currentLeader}，有效座位为：${activeSeats.join(', ')}`,
    );
  }
  const nextSeat = activeSeats[(currentIndex + 1) % activeSeats.length];
  if (nextSeat === undefined) {
    throw new Error('无法计算下一任领袖座位');
  }
  return nextSeat;
}

/** 根据对局人数计算初始牌组归属表（原书 p.41） */
export function buildInitialDeckOwnership(
  playerCount: PlayerCount,
  leaderSeat: ProtagonistSeatId = 'protagonist_1',
): Record<DeckId, PlayerSeatId> {
  const activeSeats = getActiveProtagonistSeats(playerCount);
  if (!activeSeats.includes(leaderSeat)) {
    throw new RangeError(
      `${playerCount} 人局无法将 ${leaderSeat} 设为初始领袖，有效座位为：${activeSeats.join(', ')}`,
    );
  }

  if (playerCount === 2) {
    return {
      mastermind: 'mastermind',
      deck_0: 'protagonist_1',
      deck_1: 'protagonist_1',
      deck_2: 'protagonist_1',
    };
  }
  if (playerCount === 3) {
    // 3 人局：当日领袖控 2 副，另一名主角控 1 副
    const secondary: ProtagonistSeatId =
      leaderSeat === 'protagonist_1' ? 'protagonist_2' : 'protagonist_1';
    return {
      mastermind: 'mastermind',
      deck_0: leaderSeat,
      deck_1: leaderSeat,
      deck_2: secondary,
    };
  }
  return {
    mastermind: 'mastermind',
    deck_0: 'protagonist_1',
    deck_1: 'protagonist_2',
    deck_2: 'protagonist_3',
  };
}

/**
 * 领袖轮转时的牌组归属交接纯函数（原书 p.41）：
 * - 2 人局 / 4 人局：牌组归属不随领袖变化；
 * - 3 人局：原领袖必须同步交接 1 副其当前控制的牌组给新领袖，确保新领袖恒控 2 副、另一主角恒控 1 副。
 */
export function transferDeckOwnershipOnLeaderSwitch(
  playerCount: PlayerCount,
  currentOwnership: Readonly<Record<DeckId, PlayerSeatId>>,
  previousLeader: ProtagonistSeatId,
  nextLeader: ProtagonistSeatId,
  transferredDeckId?: ProtagonistDeckId,
): Record<DeckId, PlayerSeatId> {
  const nextOwnership: Record<DeckId, PlayerSeatId> = {
    mastermind: currentOwnership.mastermind,
    deck_0: currentOwnership.deck_0,
    deck_1: currentOwnership.deck_1,
    deck_2: currentOwnership.deck_2,
  };

  const activeSeats = getActiveProtagonistSeats(playerCount);
  if (!activeSeats.includes(previousLeader) || !activeSeats.includes(nextLeader)) {
    throw new RangeError(
      `${playerCount} 人局领袖交接包含无效座位：previousLeader=${previousLeader}, nextLeader=${nextLeader}`,
    );
  }

  if (playerCount !== 3 || previousLeader === nextLeader) {
    return nextOwnership;
  }

  const previousLeaderDecks = PROTAGONIST_DECK_IDS.filter(
    (deckId) => currentOwnership[deckId] === previousLeader,
  );
  const nextLeaderDecks = PROTAGONIST_DECK_IDS.filter(
    (deckId) => currentOwnership[deckId] === nextLeader,
  );

  if (previousLeaderDecks.length !== 2 || nextLeaderDecks.length !== 1) {
    throw new Error(
      `3 人局牌组归属异常：原领袖 ${previousLeader} 控 ${previousLeaderDecks.length} 副，新领袖 ${nextLeader} 控 ${nextLeaderDecks.length} 副`,
    );
  }

  const deckToTransfer: ProtagonistDeckId =
    transferredDeckId ?? previousLeaderDecks[0]!;

  if (currentOwnership[deckToTransfer] !== previousLeader) {
    throw new Error(
      `无法移交牌组 ${deckToTransfer}：当前归属为 ${currentOwnership[deckToTransfer]}，并非原领袖 ${previousLeader}`,
    );
  }

  nextOwnership[deckToTransfer] = nextLeader;
  return nextOwnership;
}
