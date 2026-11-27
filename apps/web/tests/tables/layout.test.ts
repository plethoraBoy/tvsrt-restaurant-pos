import { describe, expect, it } from "vitest";
import {
  applyMove,
  clampToGrid,
  findFreePosition,
  hasCollision,
  movePosition,
  resolveDropPosition,
  sortByPosition,
} from "../../src/lib/tables/layout";

describe("clampToGrid", () => {
  it("clamps negative and out-of-range coordinates", () => {
    expect(clampToGrid({ posX: -5, posY: 999 })).toEqual({ posX: 0, posY: 11 });
  });

  it("rounds fractional coordinates and replaces invalid values", () => {
    expect(clampToGrid({ posX: 2.6, posY: Number.NaN })).toEqual({ posX: 3, posY: 0 });
  });
});

describe("resolveDropPosition", () => {
  it("converts pointer deltas into grid cells", () => {
    const result = resolveDropPosition({ posX: 2, posY: 3 }, { x: 120, y: -70 }, 50, 70);
    expect(result).toEqual({ posX: 4, posY: 2 });
  });

  it("falls back to a safe cell size", () => {
    const result = resolveDropPosition({ posX: 1, posY: 1 }, { x: 10, y: 10 }, 0);
    expect(result).toEqual({ posX: 1, posY: 1 });
  });
});

describe("movePosition", () => {
  it("moves one cell and clamps at the edges", () => {
    expect(movePosition({ posX: 3, posY: 3 }, "right")).toEqual({ posX: 4, posY: 3 });
    expect(movePosition({ posX: 0, posY: 0 }, "up")).toEqual({ posX: 0, posY: 0 });
  });
});

describe("collision helpers", () => {
  it("detects duplicate cells", () => {
    expect(hasCollision([{ id: "a", posX: 1, posY: 1 }])).toBe(false);
    expect(hasCollision([
      { id: "a", posX: 1, posY: 1 },
      { id: "b", posX: 1, posY: 1 },
    ])).toBe(true);
  });

  it("finds the nearest free cell", () => {
    const free = findFreePosition(
      [
        { id: "a", posX: 1, posY: 1 },
        { id: "b", posX: 2, posY: 1 },
      ],
      { posX: 1, posY: 1 },
      4,
      4
    );
    expect(free).toEqual({ posX: 0, posY: 0 });
  });

  it("moves a table without colliding with another table", () => {
    const items = [
      { id: "a", posX: 0, posY: 0 },
      { id: "b", posX: 2, posY: 0 },
    ];
    const moved = applyMove(items, "a", { posX: 2, posY: 0 }, 4, 4);
    expect(moved.find((item) => item.id === "a")).toEqual({ id: "a", posX: 1, posY: 0 });
    expect(hasCollision(moved)).toBe(false);
  });
});

describe("sortByPosition", () => {
  it("sorts row-major and keeps the original array unchanged", () => {
    const items = [
      { id: "c", number: "3", posX: 0, posY: 1 },
      { id: "a", number: "1", posX: 1, posY: 0 },
      { id: "b", number: "2", posX: 0, posY: 0 },
    ];
    expect(sortByPosition(items).map((item) => item.id)).toEqual(["b", "a", "c"]);
    expect(items[0].id).toBe("c");
  });
});
