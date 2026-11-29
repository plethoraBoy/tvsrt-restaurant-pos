/**
 * Service Deck design tokens. Framework-free on purpose: Tailwind config,
 * runtime CSS variables and components all read from this single source.
 * Colour values mirror the restaurant-first Service Deck contract.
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

/** Service Deck palette: warm neutrals, ink and one teal accent. */
export const COLOR_TOKENS: Record<ThemeMode, SemanticColors> = {
  light: {
    background: "#f4f2ed",
    foreground: "#12333b",
    surface: "#ffffff",
    surfaceRaised: "#ffffff",
    card: "#ffffff",
    cardForeground: "#12333b",
    primary: "#0e7c86",
    primaryForeground: "#ffffff",
    primaryHover: "#0e7c86",
    primaryLight: "#e8f1f0",
    secondary: "#f4f2ed",
    muted: "#f4f2ed",
    mutedForeground: "#586b70",
    border: "#d9ddd7",
    input: "#d9ddd7",
    ring: "#0e7c86",
    success: "#177245",
    warning: "#a16207",
    danger: "#b42318",
    info: "#0e7c86",
    overlay: "rgba(0, 0, 0, 0.6)",
  },
  dark: {
    background: "#101718",
    foreground: "#e8f1f0",
    surface: "#192124",
    surfaceRaised: "#192124",
    card: "#192124",
    cardForeground: "#e8f1f0",
    primary: "#4fd1c5",
    primaryForeground: "#092a2e",
    primaryHover: "#4fd1c5",
    primaryLight: "#2b3a3d",
    secondary: "#101718",
    muted: "#101718",
    mutedForeground: "#9fb2b3",
    border: "#2b3a3d",
    input: "#2b3a3d",
    ring: "#4fd1c5",
    success: "#6ee7a8",
    warning: "#f5c451",
    danger: "#ff8a80",
    info: "#4fd1c5",
    overlay: "rgba(0, 0, 0, 0.6)",
  },
};

/** 4px base unit with 8pt rhythm for work surfaces. */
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

/** Controls, panels and sheets only; no decorative or pill-shaped cards. */
export const RADII = {
  control: 4,
  panel: 6,
  sheet: 8,
} as const;

/** Elevation: borders and tonal surfaces; one shadow for overlays only. */
export const ELEVATION = {
  none: "none",
  sm: "none",
  md: "0 6px 18px rgba(0, 0, 0, 0.24)",
  lg: "0 8px 24px rgba(0, 0, 0, 0.24)",
} as const;

export interface TypeStep {
  fontSize: number;
  lineHeight: number;
  fontWeight: "400" | "500" | "600" | "700" | "800";
  tabular?: boolean;
}

/** One system typeface; numeric steps are tabular. */
export const TYPOGRAPHY = {
  typeface: {
    family: "system",
    loadedWithExpoFont: false,
    note: "No bundled font assets; React Native's system face is used.",
  },
  scale: {
    eyebrow: { fontSize: 10, lineHeight: 14, fontWeight: "600" },
    micro: { fontSize: 11, lineHeight: 16, fontWeight: "400" },
    data: { fontSize: 12, lineHeight: 18, fontWeight: "500", tabular: true },
    caption: { fontSize: 12, lineHeight: 18, fontWeight: "500" },
    label: { fontSize: 13, lineHeight: 18, fontWeight: "600" },
    body: { fontSize: 13, lineHeight: 20, fontWeight: "400" },
    "card-title": { fontSize: 14, lineHeight: 18, fontWeight: "600" },
    cardTitle: { fontSize: 14, lineHeight: 18, fontWeight: "600" },
    title: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
    "section-title": { fontSize: 18, lineHeight: 24, fontWeight: "600" },
    section: { fontSize: 18, lineHeight: 24, fontWeight: "600" },
    "page-title": { fontSize: 24, lineHeight: 30, fontWeight: "600" },
    display: { fontSize: 24, lineHeight: 30, fontWeight: "600" },
    price: { fontSize: 18, lineHeight: 24, fontWeight: "600", tabular: true },
    "price-lg": { fontSize: 24, lineHeight: 30, fontWeight: "600", tabular: true },
    priceLg: { fontSize: 24, lineHeight: 30, fontWeight: "600", tabular: true },
    total: { fontSize: 14, lineHeight: 20, fontWeight: "600", tabular: true },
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

/** Every interactive control stays at least 48dp. */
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
