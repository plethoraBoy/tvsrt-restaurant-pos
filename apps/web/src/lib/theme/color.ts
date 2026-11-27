/**
 * Centralised colour maths for the theme designer.
 *
 * Everything in this module is pure: no React, no DOM and no store imports.
 * The theme builder uses it to validate contrast and generate accessible
 * foregrounds across all theme tokens.
 */

export type ContrastTarget = "AA" | "AAA";
export type ContrastRequirement = "text" | "large" | "ui";
export type ContrastStatus = "pass" | "warning" | "fail";

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface ContrastPair {
  id: string;
  /** Foreground token key. */
  fg: string;
  /** Background token key. */
  bg: string;
  requirement: ContrastRequirement;
}

export interface ContrastFinding extends ContrastPair {
  foreground: string;
  background: string;
  ratio: number;
  required: number;
  status: ContrastStatus;
  /** Whether the pair meets the selected WCAG target. */
  pass: boolean;
  aa: boolean;
  aaa: boolean;
}

export interface ContrastFix {
  key: string;
  from: string;
  to: string;
}

export interface ContrastFixResult {
  colors: Record<string, string>;
  changes: ContrastFix[];
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const HEX_SHORT = /^#[0-9a-f]{3}$/i;

/** WCAG 2.2 minimum ratios. */
export const WCAG_RATIOS: Record<ContrastRequirement, Record<ContrastTarget, number>> = {
  text: { AA: 4.5, AAA: 7 },
  large: { AA: 3, AAA: 4.5 },
  ui: { AA: 3, AAA: 4.5 },
};

/** Critical foreground/background combinations used across the app. */
export const CONTRAST_PAIRS: ContrastPair[] = [
  { id: "body", fg: "foreground", bg: "background", requirement: "text" },
  { id: "body-card", fg: "foreground", bg: "card", requirement: "text" },
  { id: "body-table", fg: "foreground", bg: "tableBody", requirement: "text" },
  { id: "body-table-alt", fg: "foreground", bg: "tableAlt", requirement: "text" },
  { id: "body-dropdown", fg: "foreground", bg: "dropdownBackground", requirement: "text" },
  { id: "body-modal", fg: "foreground", bg: "modalBackground", requirement: "text" },
  { id: "secondary-text", fg: "textSecondary", bg: "card", requirement: "text" },
  { id: "muted", fg: "muted", bg: "card", requirement: "text" },
  { id: "muted-page", fg: "muted", bg: "background", requirement: "text" },
  { id: "card-title", fg: "cardTitle", bg: "card", requirement: "text" },
  { id: "card-description", fg: "cardDescription", bg: "card", requirement: "text" },
  { id: "section-title", fg: "sectionTitle", bg: "sectionBackground", requirement: "text" },
  { id: "section-subtitle", fg: "sectionSubtitle", bg: "sectionBackground", requirement: "text" },
  { id: "link", fg: "link", bg: "card", requirement: "text" },
  { id: "sidebar-text", fg: "sidebarForeground", bg: "sidebar", requirement: "text" },
  { id: "sidebar-muted", fg: "sidebarMuted", bg: "sidebar", requirement: "text" },
  // The shell paints the sidebar with `navigation`, not `sidebar`, so audit
  // the foreground tokens against the colour actually rendered.
  { id: "navigation-text", fg: "sidebarForeground", bg: "navigation", requirement: "text" },
  { id: "navigation-muted", fg: "sidebarMuted", bg: "navigation", requirement: "text" },
  { id: "sidebar-active-text", fg: "sidebarForeground", bg: "sidebarActive", requirement: "text" },
  { id: "sidebar-active-muted", fg: "sidebarMuted", bg: "sidebarActive", requirement: "text" },
  { id: "topbar", fg: "topbarText", bg: "header", requirement: "text" },
  { id: "input-text", fg: "inputText", bg: "inputBackground", requirement: "text" },
  { id: "input-placeholder", fg: "inputPlaceholder", bg: "inputBackground", requirement: "text" },
  { id: "table-header", fg: "tableHeaderText", bg: "tableHeader", requirement: "text" },
  { id: "tooltip", fg: "tooltipText", bg: "tooltipBackground", requirement: "text" },
  { id: "primary-button", fg: "buttonPrimaryText", bg: "buttonPrimary", requirement: "text" },
  { id: "primary-button-hover", fg: "buttonPrimaryText", bg: "buttonPrimaryHover", requirement: "text" },
  { id: "secondary-button", fg: "buttonSecondaryText", bg: "buttonSecondary", requirement: "text" },
  { id: "secondary-button-hover", fg: "buttonSecondaryText", bg: "buttonHover", requirement: "text" },
  { id: "secondary-button-active", fg: "buttonSecondaryText", bg: "buttonActive", requirement: "text" },
  { id: "badge-success", fg: "badgeSuccess", bg: "card", requirement: "text" },
  { id: "badge-warning", fg: "badgeWarning", bg: "card", requirement: "text" },
  { id: "badge-danger", fg: "badgeDanger", bg: "card", requirement: "text" },
  { id: "badge-info", fg: "badgeInfo", bg: "card", requirement: "text" },
  { id: "border", fg: "border", bg: "background", requirement: "ui" },
  { id: "divider", fg: "divider", bg: "background", requirement: "ui" },
  { id: "card-border", fg: "cardBorder", bg: "card", requirement: "ui" },
  { id: "input-border", fg: "inputBorder", bg: "inputBackground", requirement: "ui" },
  { id: "search-border", fg: "searchBorder", bg: "searchBackground", requirement: "ui" },
  { id: "button-border", fg: "buttonBorder", bg: "buttonSecondary", requirement: "ui" },
  { id: "icon", fg: "icon", bg: "card", requirement: "ui" },
  { id: "icon-hover", fg: "iconHover", bg: "card", requirement: "ui" },
  { id: "icon-active", fg: "iconActive", bg: "card", requirement: "ui" },
  { id: "sidebar-icon", fg: "sidebarIcon", bg: "sidebar", requirement: "ui" },
  { id: "sidebar-indicator", fg: "sidebarIndicator", bg: "sidebar", requirement: "ui" },
  { id: "navigation-icon", fg: "sidebarIcon", bg: "navigation", requirement: "ui" },
  { id: "navigation-indicator", fg: "sidebarIndicator", bg: "navigation", requirement: "ui" },
  { id: "sidebar-active-icon", fg: "sidebarIcon", bg: "sidebarActive", requirement: "ui" },
  { id: "sidebar-active-indicator", fg: "sidebarIndicator", bg: "sidebarActive", requirement: "ui" },
  { id: "focus-ring", fg: "focus", bg: "background", requirement: "ui" },
];

export function normalizeHex(value: string): string | null {
  const input = value.trim().toLowerCase();
  if (HEX_COLOR.test(input)) return input;
  if (HEX_SHORT.test(input)) {
    return `#${input[1]}${input[1]}${input[2]}${input[2]}${input[3]}${input[3]}`;
  }
  return null;
}

export function hexToRgb(value: string): RgbColor {
  const hex = normalizeHex(value) ?? "#000000";
  return {
    r: Number.parseInt(hex.slice(1, 3), 16),
    g: Number.parseInt(hex.slice(3, 5), 16),
    b: Number.parseInt(hex.slice(5, 7), 16),
  };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const channel = (value: number) =>
    Math.round(Math.min(255, Math.max(0, value)))
      .toString(16)
      .padStart(2, "0");
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

export interface HslColor {
  h: number;
  s: number;
  l: number;
}

/** Convert HEX to a rounded HSL triple for the colour text field. */
export function hexToHsl(value: string): HslColor {
  const { r, g, b } = hexToRgb(value);
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;
  if (delta > 0) {
    s = delta / (1 - Math.abs(2 * l - 1));
    if (max === red) h = ((green - blue) / delta) % 6;
    else if (max === green) h = (blue - red) / delta + 2;
    else h = (red - green) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }

  return {
    h: Math.round(h),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToHex({ h, s, l }: HslColor): string {
  const hue = ((h % 360) + 360) % 360;
  const saturation = Math.min(100, Math.max(0, s)) / 100;
  const lightness = Math.min(100, Math.max(0, l)) / 100;
  const c = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lightness - c / 2;
  const sector = Math.floor(hue / 60) % 6;
  const rgbValues = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ][sector];
  return rgbToHex({
    r: (rgbValues[0] + m) * 255,
    g: (rgbValues[1] + m) * 255,
    b: (rgbValues[2] + m) * 255,
  });
}

/**
 * Single parser for every text entry in the colour designer. Stored theme
 * tokens are always normalised to HEX, but designers can paste HEX (3/6 digit),
 * `rgb()`/`rgba()` or `hsl()`/`hsla()` values. Invalid input returns null so
 * the caller can keep the previous value instead of persisting garbage.
 */
export function parseColorInput(value: string): string | null {
  const input = value.trim().toLowerCase();
  const hex = normalizeHex(input);
  if (hex) return hex;

  const rgb = input.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*[,/]\s*[\d.]+)?\s*\)$/);
  if (rgb) {
    const channels = rgb.slice(1, 4).map(Number);
    if (channels.every((channel) => Number.isFinite(channel) && channel >= 0 && channel <= 255)) {
      return rgbToHex({ r: channels[0], g: channels[1], b: channels[2] });
    }
    return null;
  }

  const hsl = input.match(
    /^hsla?\(\s*(\d{1,3}(?:\.\d+)?)\s*,\s*(\d{1,3}(?:\.\d+)?)%\s*,\s*(\d{1,3}(?:\.\d+)?)%(?:\s*[,/]\s*[\d.]+)?\s*\)$/
  );
  if (hsl) {
    const [h, s, l] = hsl.slice(1, 4).map(Number);
    if (![h, s, l].every(Number.isFinite) || h > 360 || s > 100 || l > 100) return null;
    return hslToHex({ h, s, l });
  }

  return null;
}

/** Human-readable HEX + RGB + HSL hint shown beside colour inputs. */
export function describeColor(value: string): string {
  const hex = normalizeHex(value) ?? "#000000";
  const { r, g, b } = hexToRgb(hex);
  const { h, s, l } = hexToHsl(hex);
  return `${hex.toUpperCase()} · rgb(${r}, ${g}, ${b}) · hsl(${h}, ${s}%, ${l}%)`;
}

/** sRGB channel (0-255) to linear light. */
function linearChannel(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function calculateRelativeLuminance(value: string): number {
  const { r, g, b } = hexToRgb(value);
  return 0.2126 * linearChannel(r) + 0.7152 * linearChannel(g) + 0.0722 * linearChannel(b);
}

export function calculateContrastRatio(foreground: string, background: string): number {
  const first = calculateRelativeLuminance(foreground);
  const second = calculateRelativeLuminance(background);
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

export function mixHex(from: string, to: string, amount: number): string {
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  const t = Math.min(1, Math.max(0, amount));
  return rgbToHex({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  });
}

export function requiredContrast(
  requirement: ContrastRequirement,
  target: ContrastTarget = "AA"
): number {
  return WCAG_RATIOS[requirement][target];
}

export function validateWCAGContrast(
  foreground: string,
  background: string,
  requirement: ContrastRequirement = "text",
  target: ContrastTarget = "AA"
): { ratio: number; required: number; pass: boolean; aa: boolean; aaa: boolean } {
  const ratio = calculateContrastRatio(foreground, background);
  const required = requiredContrast(requirement, target);
  return {
    ratio,
    required,
    pass: ratio >= required,
    aa: ratio >= requiredContrast(requirement, "AA"),
    aaa: ratio >= requiredContrast(requirement, "AAA"),
  };
}

export interface MediaOverlay {
  enabled: boolean;
  color: string;
  /** Percentage from 0 (no overlay) to 100 (solid overlay). */
  opacity: number;
}

export interface MediaContrastFinding extends ContrastFinding {
  /** Original gradient stop or sampled image colour. */
  sourceBackground: string;
  /** Effective background after the overlay is applied. */
  overlayBackground: string;
}

/** Split a comma/space separated list of HEX stops into usable colours. */
export function parseColorStops(value: string): string[] {
  return value
    .split(/[,\s]+/)
    .map((item) => normalizeHex(item))
    .filter((item): item is string => Boolean(item));
}

/** Blend an overlay colour over a source colour using normal alpha compositing. */
export function applyMediaOverlay(color: string, overlay: MediaOverlay): string {
  if (!overlay.enabled) return color;
  const opacity = Math.min(100, Math.max(0, overlay.opacity)) / 100;
  return mixHex(color, overlay.color, opacity);
}

/**
 * Evaluate every colour stop in a gradient or sampled image and report the
 * single hardest area for the supplied foreground. This keeps text readable
 * even when part of a background is much lighter or darker than the rest.
 */
export function evaluateMediaContrast(
  foreground: string,
  backgrounds: string[],
  requirement: ContrastRequirement = "text",
  target: ContrastTarget = "AA",
  overlay?: MediaOverlay
): MediaContrastFinding | null {
  if (backgrounds.length === 0) return null;

  let worst: MediaContrastFinding | null = null;
  for (const sourceBackground of backgrounds) {
    const overlayBackground = overlay
      ? applyMediaOverlay(sourceBackground, overlay)
      : sourceBackground;
    const validation = validateWCAGContrast(foreground, overlayBackground, requirement, target);
    const finding: MediaContrastFinding = {
      id: "media-background",
      fg: "foreground",
      bg: "media",
      requirement,
      foreground,
      background: overlayBackground,
      sourceBackground,
      overlayBackground,
      ratio: validation.ratio,
      required: validation.required,
      status: validation.pass
        ? "pass"
        : validation.ratio >= requiredContrast(requirement, "AA")
          ? "warning"
          : "fail",
      pass: validation.pass,
      aa: validation.aa,
      aaa: validation.aaa,
    };
    if (!worst || finding.ratio < worst.ratio) worst = finding;
  }
  return worst;
}

/**
 * Find the smallest overlay opacity that keeps every sampled background area
 * readable. Returns 100 with `passes: false` when the overlay colour cannot
 * rescue the foreground (for example white text under a white overlay).
 */
export function suggestMediaOverlayOpacity(
  backgrounds: string[],
  foreground: string,
  target: ContrastTarget = "AA",
  overlayColor = "#0f172a",
  requirement: ContrastRequirement = "text"
): { opacity: number; passes: boolean; finding: MediaContrastFinding | null } {
  if (backgrounds.length === 0) {
    return { opacity: 0, passes: true, finding: null };
  }

  const passesAt = (opacity: number) => {
    const finding = evaluateMediaContrast(
      foreground,
      backgrounds,
      requirement,
      target,
      { enabled: true, color: overlayColor, opacity }
    );
    return Boolean(finding?.pass);
  };

  let opacity = 0;
  if (!passesAt(100)) {
    return {
      opacity: 100,
      passes: false,
      finding: evaluateMediaContrast(foreground, backgrounds, requirement, target, {
        enabled: true,
        color: overlayColor,
        opacity: 100,
      }),
    };
  }
  if (!passesAt(0)) {
    let low = 0;
    let high = 100;
    for (let index = 0; index < 24; index += 1) {
      const middle = (low + high) / 2;
      if (passesAt(middle)) high = middle;
      else low = middle;
    }
    opacity = Math.ceil(high);
  }

  return {
    opacity,
    passes: true,
    finding: evaluateMediaContrast(foreground, backgrounds, requirement, target, {
      enabled: true,
      color: overlayColor,
      opacity,
    }),
  };
}

/** Pick the readable text colour for a background. */
export function getAccessibleTextColor(
  background: string,
  options: { dark?: string; light?: string; target?: number; preferred?: string } = {}
): string {
  const target = options.target ?? 4.5;
  const dark = options.dark ?? "#0f172a";
  const light = options.light ?? "#ffffff";
  const candidates = [
    options.preferred,
    dark,
    light,
    "#000000",
    "#ffffff",
  ].filter((value): value is string => Boolean(value && normalizeHex(value)));

  let best = candidates[0] ?? dark;
  let bestRatio = 0;
  for (const candidate of candidates) {
    const ratio = calculateContrastRatio(candidate, background);
    if (ratio >= target) return candidate;
    if (ratio > bestRatio) {
      best = candidate;
      bestRatio = ratio;
    }
  }

  return generateAccessibleColor(best, background, target);
}

/**
 * Adjust a foreground toward black or white just enough to meet the target.
 * The original hue is preserved as far as possible.
 */
export function generateAccessibleColor(
  foreground: string,
  background: string,
  target = 4.5
): string {
  const original = normalizeHex(foreground) ?? "#000000";
  if (calculateContrastRatio(original, background) >= target) return original;

  const anchors = ["#000000", "#ffffff"];
  let bestColor = original;
  let bestRatio = calculateContrastRatio(original, background);

  for (const anchor of anchors) {
    if (calculateContrastRatio(anchor, background) < target) continue;
    let low = 0;
    let high = 1;
    for (let index = 0; index < 24; index += 1) {
      const middle = (low + high) / 2;
      const candidate = mixHex(original, anchor, middle);
      if (calculateContrastRatio(candidate, background) >= target) high = middle;
      else low = middle;
    }
    const candidate = mixHex(original, anchor, high);
    const ratio = calculateContrastRatio(candidate, background);
    const distance = colorDistance(original, candidate);
    const bestDistance = colorDistance(original, bestColor);
    if (
      ratio >= target &&
      (bestRatio < target || distance < bestDistance)
    ) {
      bestColor = candidate;
      bestRatio = ratio;
    }
  }

  return bestColor;
}

function colorDistance(first: string, second: string): number {
  const a = hexToRgb(first);
  const b = hexToRgb(second);
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
}

export function suggestAccessibleColors(
  foreground: string,
  background: string,
  target = 4.5
): string[] {
  const suggestions = [
    generateAccessibleColor(foreground, background, target),
    getAccessibleTextColor(background, { target }),
    mixHex(foreground, calculateRelativeLuminance(background) > 0.4 ? "#000000" : "#ffffff", 0.55),
  ]
    .map((value) => normalizeHex(value) ?? value)
    .filter((value, index, list) => list.indexOf(value) === index);
  return suggestions.slice(0, 3);
}

function fixForeground(
  original: string,
  constraints: { background: string; required: number }[]
): string {
  const passes = (candidate: string) =>
    constraints.every(
      (constraint) => calculateContrastRatio(candidate, constraint.background) >= constraint.required
    );

  if (passes(original)) return original;

  const anchors = ["#000000", "#ffffff"];
  let best: { color: string; distance: number } | null = null;

  for (const anchor of anchors) {
    if (!passes(anchor)) continue;
    let low = 0;
    let high = 1;
    for (let index = 0; index < 24; index += 1) {
      const middle = (low + high) / 2;
      if (passes(mixHex(original, anchor, middle))) high = middle;
      else low = middle;
    }
    const candidate = mixHex(original, anchor, high);
    if (!passes(candidate)) continue;
    const distance = colorDistance(original, candidate);
    if (!best || distance < best.distance) best = { color: candidate, distance };
  }

  if (best) return best.color;

  // Mixed light and dark backgrounds: choose the anchor with the best
  // worst-case contrast. This is rare, but it keeps the result predictable.
  const score = (candidate: string) =>
    Math.min(
      ...constraints.map((constraint) =>
        calculateContrastRatio(candidate, constraint.background)
      )
    );
  return score("#000000") >= score("#ffffff") ? "#000000" : "#ffffff";
}

export function validateThemeTokens(
  colors: Record<string, string>,
  target: ContrastTarget = "AA"
): ContrastFinding[] {
  return CONTRAST_PAIRS.map((pair) => {
    const foreground = colors[pair.fg] ?? "#000000";
    const background = colors[pair.bg] ?? "#ffffff";
    const ratio = calculateContrastRatio(foreground, background);
    const required = requiredContrast(pair.requirement, target);
    const passThreshold = requiredContrast(pair.requirement, "AA");
    const status: ContrastStatus =
      ratio >= required ? "pass" : ratio >= passThreshold ? "warning" : "fail";
    return {
      ...pair,
      foreground,
      background,
      ratio,
      required,
      status,
      pass: ratio >= required,
      aa: ratio >= requiredContrast(pair.requirement, "AA"),
      aaa: ratio >= requiredContrast(pair.requirement, "AAA"),
    };
  });
}

/** Alias kept for callers that prefer the more descriptive name. */
export const evaluateThemeContrast = validateThemeTokens;

export function validateComponentStates(
  colors: Record<string, string>,
  target: ContrastTarget = "AA"
): ContrastFinding[] {
  const ids = new Set([
    "primary-button",
    "primary-button-hover",
    "secondary-button",
    "secondary-button-hover",
    "secondary-button-active",
  ]);
  return validateThemeTokens(colors, target).filter((finding) => ids.has(finding.id));
}

export function autoFixThemeContrast(
  colors: Record<string, string>,
  target: ContrastTarget = "AA",
  scope: "text" | "all" = "text"
): ContrastFixResult {
  const pairs =
    scope === "all"
      ? CONTRAST_PAIRS
      : CONTRAST_PAIRS.filter(
          (pair) => pair.requirement === "text" || pair.requirement === "large"
        );

  const grouped = new Map<string, { background: string; required: number }[]>();
  for (const pair of pairs) {
    const foreground = colors[pair.fg];
    const background = colors[pair.bg];
    if (!foreground || !background) continue;
    const list = grouped.get(pair.fg) ?? [];
    list.push({
      background,
      required: requiredContrast(pair.requirement, target),
    });
    grouped.set(pair.fg, list);
  }

  const next = { ...colors };
  const changes: ContrastFix[] = [];
  for (const [key, constraints] of grouped) {
    const original = next[key];
    if (!original) continue;
    const fixed = fixForeground(original, constraints);
    if (fixed.toLowerCase() !== original.toLowerCase()) {
      next[key] = fixed;
      changes.push({ key, from: original, to: fixed });
    }
  }

  return { colors: next, changes };
}

export const autoFixContrast = autoFixThemeContrast;
