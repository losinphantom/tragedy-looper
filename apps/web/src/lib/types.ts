/**
 * 前端视图类型统一从协议导出的 ProjectedMatchView 派生，
 * 不直接依赖 @tragedy-looper/engine 运行时，杜绝把机密剧本目录打进前端包。
 */
import type { EngineAction, MatchSnapshotMessage, ProjectedMatchView } from '@tragedy-looper/protocol';

export type MatchView = ProjectedMatchView;
export type DayView = MatchView['dayState'];
export type LoopView = MatchView['loopState'];
export type CharacterState = DayView['characters'][string];
export type PlacedCard = DayView['placedCards'][number];
export type ResolvedCard = DayView['lastResolvedCards'][number];
export type PendingView = NonNullable<DayView['pendingDecision']>;
export type CardTarget = PlacedCard['target'];
export type AuditEntry = MatchView['auditLog'][number];
export type SecretScenario = NonNullable<MatchView['secretScenario']>;
export type HandView = MatchView['hands'][keyof MatchView['hands']];
export type ActionType = EngineAction['type'];
export type Snapshot = MatchSnapshotMessage;

/** 按 kind 精确收窄待决类型 */
export type PendingOf<K extends PendingView['kind']> = Extract<PendingView, { kind: K }>;

/** 任意引擎动作去掉 actorSeat 后的载荷，由客户端补齐当前座位 */
export type ActionDraft = EngineAction extends infer A
  ? A extends { actorSeat: unknown } ? Omit<A, 'actorSeat'> : never
  : never;
