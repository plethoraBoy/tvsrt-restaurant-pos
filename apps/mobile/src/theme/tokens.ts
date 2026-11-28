/**
 * Night Service design tokens. Framework-free on purpose: Tailwind config,
 * runtime CSS variables and components all read from this single source.
 * Colour values are defined locally rather than imported from the shared brand
 * palette because the native app has its own dark-first visual direction.
 */

export type ThemeMode = "light" | "dark";

export interface SemanticColors {
  background: string;
  foreground: string;
  surface: string;
  surfaceRaised: string;
  card: string;
  cardForeground: string;
  primary: string;
  primaryForeground: string;
  primaryHover: string;
  primaryLight: string;
  secondary: string;
  muted: string;
  mutedForeground: string;
  border: string;
  input: string;
  ring: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  overlay: string;
}

/** Night Service palette — one accent, functional semantic colours. */
export const COLOR_TOKENS: Record<ThemeMode, SemanticColors> = {
  light: {
    background: "#f4f6fa",
    foreground: "#0f172a",
    surface: "#ffffff",
    surfaceRaised: "#ffffff",
    card: "#ffffff",
    cardForeground: "#0f172a",
    primary: "#0e7c86",
    primaryForeground: "#ffffff",
    primaryHover: "#0b626b",
    primaryLight: "#e6f4f5",
    secondary: "#eef2f7",
    muted: "#eef2f7",
    mutedForeground: "#64748b",
    border: "#e2e8f0",
    input: "#e2e8f0",
    ring: "#0e7c86",
    success: "#15803d",
    warning: "#b45309",
    danger: "#b91c1c",
    info: "#1d4ed8",
    overlay: "rgba(0, 0, 0, 0.6)",
  },
  dark: {
    background: "#0a1018",
    foreground: "#f8fafc",
    surface: "#111b29",
    surfaceRaised: "#17243a",
    card: "#111b29",
    cardForeground: "#f8fafc",
    primary: "#5eead4",
    primaryForeground: "#042f2e",
    primaryHover: "#99f6e4",
    primaryLight: "#123b3a",
    secondary: "#17243a",
    muted: "#17243a",
    mutedForeground: "#94a3b8",
    border: "#25344a",
    input: "#25344a",
    ring: "#5eead4",
    success: "#4ade80",
    warning: "#fbbf24",
    danger: "#f87171",
    info: "#60a5fa",
    overlay: "rgba(0, 0, 0, 0.6)",
  },
};

/** 8pt rhythm with 4px half-steps for optical alignment. */
export const SPACING = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

export const RADII = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 9999,
} as const;

/** Elevation expressed as Tailwind boxShadow strings. */
export const ELEVATION = {
  none: "none",
  sm: "0 1px 2px rgba(2, 6, 23, 0.08)",
  md: "0 4px 12px rgba(2, 6, 23, 0.16)",
  lg: "0 12px 32px rgba(2, 6, 23, 0.24)",
} as const;

export interface TypeStep {
  fontSize: number;
  lineHeight: number;
  fontWeight: "400" | "500" | "600" | "700" | "800";
  tabular?: boolean;
}

/** One system typeface; money steps are tabular. */
export const TYPOGRAPHY = {
  typeface: {
    family: "system",
    loadedWithExpoFont: false,
    note: "No bundled font assets; React Native's system face is used.",
  },
  scale: {
    caption: { fontSize: 12, lineHeight: 16, fontWeight: "500" },
    label: { fontSize: 13, lineHeight: 18, fontWeight: "600" },
    body: { fontSize: 14, lineHeight: 20, fontWeight: "400" },
    "card-title": { fontSize: 16, lineHeight: 22, fontWeight: "700" },
    cardTitle: { fontSize: 16, lineHeight: 22, fontWeight: "700" },
    title: { fontSize: 18, lineHeight: 24, fontWeight: "700" },
    "section-title": { fontSize: 20, lineHeight: 26, fontWeight: "800" },
    section: { fontSize: 20, lineHeight: 26, fontWeight: "800" },
    display: { fontSize: 30, lineHeight: 36, fontWeight: "800" },
    price: { fontSize: 22, lineHeight: 28, fontWeight: "700", tabular: true },
    "price-lg": { fontSize: 34, lineHeight: 40, fontWeight: "800", tabular: true },
    priceLg: { fontSize: 34, lineHeight: 40, fontWeight: "800", tabular: true },
    total: { fontSize: 16, lineHeight: 22, fontWeight: "700", tabular: true },
  } satisfies Record<string, TypeStep>,
} as const;

/** NativeWind media-query breakpoints; phone is the unqualified default. */
export const BREAKPOINTS = {
  phone: 0,
  sm: 640,
  md: 768,
  tablet: 768,
  lg: 1024,
  xl: 1280,
} as const;

/** Every interactive control is at least 48dp. */
export const TOUCH_TARGET = {
  min: 48,
  keypadKey: 56,
  primaryButton: 52,
  iconButton: 48,
} as const;

/** Onboarding column and tablet cart pane bounds. */
export const LAYOUT = {
  onboardingMaxWidth: 720,
  cartPanelMinWidth: 320,
  cartPanelWidth: "34%",
  cartPanelMaxWidth: 440,
} as const;

/** Motion durations in milliseconds. */
export const MOTION = {
  pressIn: 90,
  pressOut: 160,
  screen: 180,
  sheet: 260,
  toast: 220,
  shimmer: 1200,
} as const;

export const DESIGN_TOKENS = {
  color: COLOR_TOKENS,
  spacing: SPACING,
  radius: RADII,
  elevation: ELEVATION,
  typography: TYPOGRAPHY,
  breakpoints: BREAKPOINTS,
  touchTarget: TOUCH_TARGET,
  layout: LAYOUT,
  motion: MOTION,
} as const;
