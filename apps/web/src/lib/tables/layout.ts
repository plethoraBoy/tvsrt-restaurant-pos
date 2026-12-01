export const GRID_COLUMNS = 12;
export const GRID_ROWS = 12;
/** Tall enough for a table label, optional merge label and a status control. */
export const CELL_HEIGHT_PX = 124;

export interface GridPoint {
  posX: number;
  posY: number;
}

export interface PositionedItem extends GridPoint {
  id: string;
}

export type Direction = "up" | "down" | "left" | "right";

export function clampPoint(point: GridPoint, columns: number, rows: number): GridPoint {
  const safeX = Number.isFinite(point.posX) ? Math.round(point.posX) : 0;
  const safeY = Number.isFinite(point.posY) ? Math.round(point.posY) : 0;
  return {
    posX: Math.min(Math.max(0, safeX), Math.max(0, columns - 1)),
    posY: Math.min(Math.max(0, safeY), Math.max(0, rows - 1)),
  };
}

export function clampToGrid(point: GridPoint): GridPoint {
  return clampPoint(point, GRID_COLUMNS, GRID_ROWS);
}

export function positionKey(point: GridPoint): string {
  return `${point.posX}:${point.posY}`;
}

/**
 * Legacy floors store grid cells (0-11); newer drags store pixels. Mixing both
 * on one canvas misplaces tables, so callers pick a single coordinate system.
 */
export function isGridCoords(point: GridPoint): boolean {
  return (
    Number.isInteger(point.posX) &&
    Number.isInteger(point.posY) &&
    point.posX >= 0 &&
    point.posY >= 0 &&
    point.posX < GRID_COLUMNS &&
    point.posY < GRID_ROWS
  );
}

export function resolveDropPosition(
  origin: GridPoint,
  delta: { x: number; y: number },
  cellWidthPx: number,
  cellHeightPx: number = CELL_HEIGHT_PX
): GridPoint {
  const width = cellWidthPx > 0 ? cellWidthPx : CELL_HEIGHT_PX;
  const height = cellHeightPx > 0 ? cellHeightPx : CELL_HEIGHT_PX;
  return clampToGrid({
    posX: origin.posX + Math.round(delta.x / width),
    posY: origin.posY + Math.round(delta.y / height),
  });
}

export function movePosition(point: GridPoint, direction: Direction): GridPoint {
  switch (direction) {
    case "up":
      return clampToGrid({ ...point, posY: point.posY - 1 });
    case "down":
      return clampToGrid({ ...point, posY: point.posY + 1 });
    case "left":
      return clampToGrid({ ...point, posX: point.posX - 1 });
    case "right":
      return clampToGrid({ ...point, posX: point.posX + 1 });
  }
}

export function hasCollision(items: readonly PositionedItem[]): boolean {
  const seen = new Set<string>();
  for (const item of items) {
    const key = positionKey(item);
    if (seen.has(key)) return true;
    seen.add(key);
  }
  return false;
}

export function findFreePosition(
  items: readonly PositionedItem[],
  preferred: GridPoint,
  columns: number = GRID_COLUMNS,
  rows: number = GRID_ROWS
): GridPoint | null {
  const occupied = new Set(items.map(positionKey));
  const start = clampPoint(preferred, columns, rows);
  if (!occupied.has(positionKey(start))) return start;

  const maxRadius = Math.max(columns, rows);
  for (let radius = 1; radius < maxRadius; radius += 1) {
    for (let offsetY = -radius; offsetY <= radius; offsetY += 1) {
      for (let offsetX = -radius; offsetX <= radius; offsetX += 1) {
        if (Math.max(Math.abs(offsetX), Math.abs(offsetY)) !== radius) continue;
        const candidate = clampPoint(
          { posX: start.posX + offsetX, posY: start.posY + offsetY },
          columns,
          rows
        );
        if (!occupied.has(positionKey(candidate))) return candidate;
      }
    }
  }
  return null;
}

export function applyMove<T extends PositionedItem>(
  items: readonly T[],
  id: string,
  target: GridPoint,
  columns: number = GRID_COLUMNS,
  rows: number = GRID_ROWS
): T[] {
  const moving = items.find((item) => item.id === id);
  if (!moving) return [...items];
  const others = items.filter((item) => item.id !== id);
  const free = findFreePosition(others, target, columns, rows);
  if (!free) return [...items];
  return items.map((item) => (item.id === id ? { ...item, ...free } : item));
}

export function sortByPosition<T extends PositionedItem & { number: string }>(items: readonly T[]): T[] {
  return [...items].sort((left, right) => {
    if (left.posY !== right.posY) return left.posY - right.posY;
    if (left.posX !== right.posX) return left.posX - right.posX;
    return left.number.localeCompare(right.number);
  });
}
