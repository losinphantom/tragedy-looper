/**
 * 2×2 移动落点实时预览（复用 @tragedy-looper/shared 的 R-05 移动合成代数）。
 * 仅使用当前视角已知的牌面（己方牌与已翻开牌），他人暗置牌不参与推算，杜绝信息泄露。
 */
import {
  resolveMoveDestination, type ActionCardKind, type LocationId, type MoveDirection,
} from '@tragedy-looper/shared';

const KIND_TO_DIRECTION: Partial<Record<ActionCardKind, MoveDirection>> = {
  move_horizontal: 'horizontal',
  move_vertical: 'vertical',
  move_diagonal: 'diagonal',
};

export function moveDirectionOf(kind: ActionCardKind | undefined): MoveDirection | undefined {
  return kind === undefined ? undefined : KIND_TO_DIRECTION[kind];
}

export function isMoveKind(kind: ActionCardKind | undefined): boolean {
  return moveDirectionOf(kind) !== undefined;
}

export interface MovePreviewInput {
  readonly from: LocationId;
  /** 正在选中的手牌类别 */
  readonly cardKind: ActionCardKind;
  /** 该角色身上本视角已知的其他行动牌类别（含己方已暗置与已翻开牌） */
  readonly knownKinds?: readonly ActionCardKind[];
  /** 角色卡面禁入区 */
  readonly forbiddenLocations: readonly LocationId[];
  /** 医生 3 心等能力解除禁入区 */
  readonly forbiddenRevoked?: boolean;
}

export interface MovePreview {
  readonly from: LocationId;
  /** 合成后（禁入检查前）的落点 */
  readonly target: LocationId;
  /** 实际落点（被禁入时原地不动） */
  readonly destination: LocationId;
  readonly moved: boolean;
  readonly blockedByForbidden: boolean;
  /** 是否与已知其他移动牌合成 */
  readonly combined: boolean;
  /** 已知存在移动禁止，整次移动将被取消 */
  readonly cancelledByForbid: boolean;
}

export function previewMove(input: MovePreviewInput): MovePreview | undefined {
  const own = moveDirectionOf(input.cardKind);
  if (!own) return undefined;
  const known = input.knownKinds ?? [];
  const others = known.map(moveDirectionOf).filter((d): d is MoveDirection => d !== undefined);
  const forbidden = input.forbiddenRevoked ? [] : input.forbiddenLocations;
  const resolution = resolveMoveDestination(input.from, [own, ...others], forbidden);
  const cancelledByForbid = known.includes('forbid_movement');
  return {
    from: input.from,
    target: resolution.targetBeforeForbiddenCheck,
    destination: cancelledByForbid ? input.from : resolution.destination,
    moved: !cancelledByForbid && resolution.moved,
    blockedByForbidden: resolution.blockedByForbidden,
    combined: others.length > 0,
    cancelledByForbid,
  };
}
