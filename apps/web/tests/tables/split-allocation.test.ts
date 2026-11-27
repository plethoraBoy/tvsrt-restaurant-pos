import { describe, expect, it } from "vitest";
import {
  allocateMinor,
  majorToMinor,
  remainingMinor,
  splitByPercentages,
  splitEvenly,
  validateCustomAmounts,
} from "../../src/lib/tables/split-allocation";

describe("allocateMinor", () => {
  it("distributes an even split with the remainder on the first cell", () => {
    expect(allocateMinor(1000, [1, 1, 1])).toEqual([334, 333, 333]);
  });

  it("keeps exact proportional splits exact", () => {
    expect(allocateMinor(100, [1, 2, 1])).toEqual([25, 50, 25]);
  });

  it("assigns the remainder to the largest fraction", () => {
    expect(allocateMinor(101, [1, 2])).toEqual([34, 67]);
  });

  it("treats all-zero weights as equal weights", () => {
    expect(allocateMinor(10, [0, 0])).toEqual([5, 5]);
  });

  it("rejects invalid inputs", () => {
    expect(() => allocateMinor(10.5, [1])).toThrow(RangeError);
    expect(() => allocateMinor(10, [-1])).toThrow(RangeError);
  });
});

describe("split helpers", () => {
  it("splits evenly", () => {
    expect(splitEvenly(100, 4)).toEqual([25, 25, 25, 25]);
  });

  it("splits by percentages", () => {
    expect(splitByPercentages(1000, [50, 30, 20])).toEqual([500, 300, 200]);
  });

  it("validates custom amounts against the order total", () => {
    expect(validateCustomAmounts(1000, [400, 600])).toBe(true);
    expect(validateCustomAmounts(1000, [400, 599])).toBe(false);
    expect(validateCustomAmounts(1000, [400, 600.5])).toBe(false);
  });

  it("computes remaining minor units", () => {
    expect(remainingMinor(1000, [250, 250])).toBe(500);
    expect(remainingMinor(1000, [Number.NaN, 250])).toBe(750);
  });

  it("converts major currency input to minor units", () => {
    expect(majorToMinor("12.34")).toBe(1234);
    expect(majorToMinor("not-a-number")).toBe(Number.NaN);
  });
});
