/**
 * Pure editing rules for the reusable numeric/decimal keypad. Kept separate
 * from React Native so the behaviour can be unit tested without a renderer.
 */

/** Maximum number of characters accepted by the keypad. */
const DEFAULT_MAX_LENGTH = 12;

/** Append a digit, blocking leading-zero runs and overlong input. */
export function appendDigit(value: string, digit: string, maxLength = DEFAULT_MAX_LENGTH): string {
  if (!/^[0-9]$/.test(digit)) return value;
  // The keypad only produces digits and one separator; sanitize anything else
  // so a malformed incoming value cannot grow indefinitely.
  const current = /^[0-9]*\.?[0-9]*$/.test(value) ? value : "";
  if (current.length >= maxLength) return current;
  if (current === "0") return digit;
  if (!current) return digit;
  return `${current}${digit}`;
}

/** Add a single decimal separator, normalising an empty value to `0.`. */
export function appendDecimal(value: string): string {
  if (value.includes(".")) return value;
  return value ? `${value}.` : "0.";
}

/** Remove the last character; a single leftover character clears the field. */
export function backspace(value: string): string {
  return value.length <= 1 ? "" : value.slice(0, -1);
}

/** Display text for an empty keypad value. */
export function keypadDisplay(value: string, placeholder = "0"): string {
  return value || placeholder;
}
