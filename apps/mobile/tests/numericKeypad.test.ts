import { describe, expect, it } from "vitest";
import { appendDecimal, appendDigit, backspace, keypadDisplay } from "@/lib/numericKeypad";

describe("numeric keypad editing rules", () => {
  it("appends digits without allowing leading-zero runs", () => {
    expect(appendDigit("", "5")).toBe("5");
    expect(appendDigit("0", "5")).toBe("5");
    expect(appendDigit("12", "3")).toBe("123");
    expect(appendDigit("0", "0")).toBe("0");
    expect(appendDigit("abc", "7")).toBe("7");
  });

  it("limits the number of digits", () => {
    expect(appendDigit("123", "4", 3)).toBe("123");
    expect(appendDigit("12.5", "4", 4)).toBe("12.5");
  });

  it("adds at most one decimal separator", () => {
    expect(appendDecimal("")).toBe("0.");
    expect(appendDecimal("12")).toBe("12.");
    expect(appendDecimal("12.")).toBe("12.");
    expect(appendDecimal("12.5")).toBe("12.5");
  });

  it("deletes one character at a time and clears a single remainder", () => {
    expect(backspace("12.")).toBe("12");
    expect(backspace("12")).toBe("1");
    expect(backspace("1")).toBe("");
    expect(backspace("")).toBe("");
  });

  it("formats an empty value for display", () => {
    expect(keypadDisplay("")).toBe("0");
    expect(keypadDisplay("12.5")).toBe("12.5");
    expect(keypadDisplay("", "-")).toBe("-");
  });
});
