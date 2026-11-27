/**
 * Some Android skins (Samsung edge displays, cutout emulation) report absurdly
 * large safe-area insets. Layouts must stay usable, so clamp insets to a sane
 * maximum instead of letting one bad value push the whole POS screen down.
 */
export const MAX_TOP_INSET = 32;
export const MAX_BOTTOM_INSET = 32;

export function safeTopInset(value: number | undefined): number {
  return Math.min(Math.max(value ?? 0, 0), MAX_TOP_INSET);
}

export function safeBottomInset(value: number | undefined): number {
  return Math.min(Math.max(value ?? 0, 0), MAX_BOTTOM_INSET);
}
