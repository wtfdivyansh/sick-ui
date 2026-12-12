export type OtpCharType = "numeric" | "alphanumeric";

export interface OtpCellSpec {
  index: number;
  groupIndex: number;
  indexInGroup: number;
  /** First cell in the whole cluster: left corners are the only rounded lefts. */
  isFirst: boolean;
  /** Last cell in the whole cluster: right corners are the only rounded rights. */
  isLast: boolean;
  /** Last cell in its own group; it has no neighbour on its right inside the group. */
  isGroupLast: boolean;
}

export function totalFromGroups(groups: number[]): number {
  return groups.reduce((sum, count) => sum + Math.max(0, Math.floor(count)), 0);
}

export function layoutCells(groups: number[]): OtpCellSpec[] {
  const total = totalFromGroups(groups);
  const cells: OtpCellSpec[] = [];
  let index = 0;

  groups.forEach((rawCount, groupIndex) => {
    const count = Math.max(0, Math.floor(rawCount));
    for (let indexInGroup = 0; indexInGroup < count; indexInGroup += 1) {
      cells.push({
        index,
        groupIndex,
        indexInGroup,
        isFirst: index === 0,
        isLast: index === total - 1,
        isGroupLast: indexInGroup === count - 1,
      });
      index += 1;
    }
  });

  return cells;
}

/**
 * The radius rule is constant for the life of the layout: only the cluster's
 * outermost ends are rounded, so merging gaps never changes a corner.
 */
export function cellRadii(index: number, total: number, radius: number) {
  const first = index === 0;
  const last = index === total - 1;
  return {
    borderTopLeftRadius: first ? radius : 0,
    borderBottomLeftRadius: first ? radius : 0,
    borderTopRightRadius: last ? radius : 0,
    borderBottomRightRadius: last ? radius : 0,
  };
}

export function reservedWidth(
  groups: number[],
  cellWidth: number,
  gapOpen: number,
  groupGap: number,
): number {
  const total = totalFromGroups(groups);
  const groupCount = groups.length;
  return (
    total * cellWidth +
    Math.max(0, total - groupCount) * gapOpen +
    Math.max(0, groupCount - 1) * groupGap
  );
}

export function sanitizeCode(value: string, type: OtpCharType): string {
  return type === "numeric"
    ? value.replace(/\D+/g, "")
    : value.replace(/[^a-zA-Z0-9]+/g, "");
}

export function pointerToCellIndex(
  clientX: number,
  rects: readonly DOMRect[],
): number {
  if (rects.length === 0) return 0;

  for (let index = 0; index < rects.length; index += 1) {
    const rect = rects[index];
    if (clientX >= rect.left && clientX <= rect.right) return index;
  }

  let nearest = 0;
  let nearestDistance = Number.POSITIVE_INFINITY;
  rects.forEach((rect, index) => {
    const distance = Math.abs(clientX - (rect.left + rect.right) / 2);
    if (distance < nearestDistance) {
      nearest = index;
      nearestDistance = distance;
    }
  });
  return nearest;
}
