import { create } from "zustand";
import { ENTERPRISE_NAV_KEYS } from "@restaurant-pos/shared";
import { SKYVIEW_THEMES, SKYVIEW_TOKENS } from "@restaurant-pos/configuration";
import {
  COMPONENTS,
  COMPONENT_BY_ID,
  COMPONENT_IDS,
  collectResolvedComponentAttributes,
  collectResolvedComponentVariables,
  formatPropertyValue,
  getPropertyDefinition,
  type ComponentId,
  type ComponentOverrideMap,
  type ComponentThemeValue,
  type StudioMode,
} from "@/lib/theme/componentRegistry";
import {
  BUILT_IN_PRESET_IDS,
  THEME_PRESETS,
  createPresetConfig,
  type BuiltInPresetId,
} from "@/lib/theme/themePresets";
import {
  autoFixThemeContrast,
  getAccessibleTextColor,
  type ContrastTarget,
} from "@/lib/theme/color";
import {
  THEME_PROFILE_CODE,
  THEME_PROFILE_SCHEMA,
  THEME_PROFILE_VERSION,
  canManageThemeProfiles,
  fetchThemeProfile,
  saveThemeProfile,
} from "@/lib/theme/themeProfileApi";
import {
  fetchThemeConfig,
  resetThemeConfig,
  saveThemeConfig,
  themeConfigScopeKey,
  type ThemeConfigResult,
  type ThemeConfigScope,
  type ThemeConfigSelector,
} from "@/lib/api";
import { readThemePreference, useThemeStore, type Theme } from "@/store/themeStore";

export type { BuiltInPresetId } from "@/lib/theme/themePresets";
export type {
  ComponentId,
  ComponentOverrideMap,
  ComponentThemeValue,
  StudioMode,
} from "@/lib/theme/componentRegistry";

export const THEME_BUILDER_STORAGE_KEY = "pos_theme_builder_v1";
export const THEME_BUILDER_CONFIG_VERSION = 2;
export const THEME_BUILDER_LIBRARY_STORAGE_KEY = "pos_theme_builder_library_v1";
export const THEME_PROFILE_META_STORAGE_KEY = "pos_theme_profile_meta_v1";
/** Cache only: the server is authoritative for scoped theme configuration. */
export const THEME_SCOPE_STORAGE_KEY = "pos_theme_config_scope_v1";
export const THEME_SCOPE_META_STORAGE_KEY = "pos_theme_config_meta_v1";

/**
 * Theme navigation preferences follow the frozen enterprise catalog instead of
 * maintaining a second key list. `settings` is retained as the one legacy
 * always-visible key used by older saved preferences.
 */
export const BUILTIN_NAV_KEYS: readonly string[] = Array.from(
  new Set<string>(["settings", ...ENTERPRISE_NAV_KEYS])
);

export type BuiltInNavKey = string;
export type ThemeMode = "light" | "dark";
export type ThemeAppearance = "light" | "dark" | "system" | "auto";
export type DensityPreset = "compact" | "comfortable" | "spacious";
export type FontPreset = "inter" | "system" | "tamil" | "serif" | "mono";
export type SidebarPosition = "left" | "right";
export type BackgroundTexture = "flat" | "soft" | "tinted";
export type ToastPosition = "top-right" | "top-center" | "bottom-right" | "bottom-left";
export type HoverAnimation = "none" | "tint" | "border" | "lift";
export type RadiusScale = "none" | "xs" | "sm" | "md" | "lg" | "xl";

/** Legacy `auto` payloads are accepted on import but never persisted as a mode. */
function normalizeThemeAppearance(appearance: ThemeAppearance): Theme {
  return appearance === "auto" ? "system" : appearance;
}

/** Exact radius values offered by the global radius control. */
export const RADIUS_SCALE_VALUES: Record<RadiusScale, number> = {
  none: 0,
  xs: 2,
  sm: 4,
  md: 6,
  lg: 8,
  xl: 12,
};

export interface ThemeAccessibilityConfig {
  /** Recalculate readable foregrounds whenever a background token changes. */
  autoContrast: boolean;
  /** WCAG target used by the live checker and the fix actions. */
  target: ContrastTarget;
  /** Show inline warnings for manually overridden colours. */
  warnOnFail: boolean;
}

export interface ThemeDesignTokensConfig {
  /** Last applied global radius preset, or custom when edited per component. */
  radiusScale: RadiusScale | "custom";
  borderStyle: "solid" | "dashed" | "none";
  focusOffset: number;
  anchorGutter: number;
  /** Explicit readable overlay for image and gradient surfaces. */
  mediaOverlay: {
    enabled: boolean;
    color: string;
    opacity: number;
  };
}

export const COLOR_KEYS = [
  "background",
  "foreground",
  "card",
  "surface",
  "secondary",
  "accent",
  "primary",
  "header",
  "navigation",
  "textSecondary",
  "muted",
  "border",
  "divider",
  "hover",
  "active",
  "focus",
  "selection",
  "link",
  "buttonPrimary",
  "buttonPrimaryText",
  "buttonPrimaryHover",
  "buttonSecondary",
  "buttonSecondaryText",
  "buttonSuccess",
  "buttonDanger",
  "buttonWarning",
  "buttonOutline",
  "buttonGhost",
  "buttonBorder",
  "buttonHover",
  "buttonActive",
  "buttonDisabled",
  "cardBorder",
  "cardTitle",
  "cardDescription",
  "sectionBackground",
  "sectionBorder",
  "sectionTitle",
  "sectionSubtitle",
  "sidebar",
  "sidebarForeground",
  "sidebarMuted",
  "sidebarActive",
  "sidebarBorder",
  "sidebarIcon",
  "sidebarIndicator",
  "topbarText",
  "searchBackground",
  "searchBorder",
  "inputBackground",
  "inputText",
  "inputPlaceholder",
  "inputBorder",
  "inputFocus",
  "inputError",
  "inputSuccess",
  "tableHeader",
  "tableHeaderText",
  "tableBody",
  "tableAlt",
  "tableHover",
  "tableBorder",
  "modalBackground",
  "backdrop",
  "dropdownBackground",
  "tooltipBackground",
  "tooltipText",
  "badgeSuccess",
  "badgeWarning",
  "badgeDanger",
  "badgeInfo",
  "badgeNeutral",
  "icon",
  "iconHover",
  "iconActive",
] as const;

export type ThemeColorKey = (typeof COLOR_KEYS)[number];
export type ThemeColors = Record<ThemeColorKey, string>;

/** Tokens that act as a surface behind text or controls. */
const BACKGROUND_COLOR_KEYS = new Set<ThemeColorKey>([
  "background", "card", "surface", "secondary", "header", "navigation",
  "tableHeader", "tableBody", "tableAlt", "tableHover", "dropdownBackground",
  "modalBackground", "tooltipBackground", "sectionBackground", "sidebar",
  "buttonPrimary", "buttonPrimaryHover", "buttonSecondary", "buttonHover",
  "buttonActive", "buttonOutline", "buttonGhost", "buttonDisabled",
  "inputBackground", "searchBackground", "hover", "active", "selection",
  "accent",
]);

export interface ThemeNavPreference {
  key: BuiltInNavKey;
  visible: boolean;
  label: string;
}

export interface CustomSection {
  id: string;
  title: string;
  body: string;
  linkLabel: string;
  href: string;
  visible: boolean;
  showInNav: boolean;
}

export interface ThemeButtonsConfig {
  height: number;
  paddingX: number;
  fontSize: number;
  fontWeight: number;
  shadow: boolean;
  transitionMs: number;
  iconGap: number;
  uppercase: boolean;
}

export interface ThemeCardsConfig {
  borderWidth: number;
  headerStyle: "plain" | "bordered" | "tinted";
  footerStyle: "plain" | "bordered" | "tinted";
  titleSize: number;
  descriptionSize: number;
  elevation: number;
  hoverEffect: HoverAnimation;
}

export interface ThemeSectionStyleConfig {
  backgroundStyle: "surface" | "card" | "transparent";
  borderWidth: number;
  align: "left" | "center" | "right";
  width: "full" | "contained";
  divider: boolean;
  shadow: boolean;
  titleSize: number;
  subtitleSize: number;
}

export interface ThemeSidebarConfig {
  width: number;
  collapsedWidth: number;
  itemHeight: number;
  itemGap: number;
  iconSize: number;
  logoSize: number;
  borderWidth: number;
  shadow: boolean;
  indicatorWidth: number;
  nestedIndent: number;
  collapseAnimationMs: number;
  typographySize: number;
  typographyWeight: number;
}

export interface ThemeHeaderConfig {
  height: number;
  searchRadius: number;
  alignment: "start" | "center" | "end";
  sticky: boolean;
  iconSize: number;
  actionGap: number;
  profileRadius: number;
}

export interface ThemeTypographyConfig {
  bodyFont: FontPreset;
  headingFont: FontPreset;
  baseSize: number;
  h1: number;
  h2: number;
  h3: number;
  h4: number;
  h5: number;
  h6: number;
  bodySize: number;
  smallSize: number;
  weight: number;
  headingWeight: number;
  lineHeight: number;
  letterSpacing: number;
  textTransform: "none" | "uppercase" | "capitalize";
  headingColorKey: ThemeColorKey;
  paragraphColorKey: ThemeColorKey;
  linkWeight: number;
  linkUnderline: boolean;
}

export interface ThemeInputsConfig {
  radius: number;
  height: number;
  paddingX: number;
  labelSize: number;
  focusRingWidth: number;
  disabledOpacity: number;
  selectRadius: number;
  checkboxSize: number;
  switchWidth: number;
  textareaMinHeight: number;
}

export interface ThemeTablesConfig {
  headerSize: number;
  cellPadding: number;
  radius: number;
  borderWidth: number;
  shadow: boolean;
  emptyPadding: number;
  paginationRadius: number;
  sortIconSize: number;
}

export interface ThemeOverlaysConfig {
  modalWidth: number;
  modalRadius: number;
  modalShadow: boolean;
  backdropOpacity: number;
  popupRadius: number;
  tooltipRadius: number;
  animationMs: number;
}

export interface ThemeBadgesConfig {
  radius: number;
  paddingX: number;
  paddingY: number;
  fontSize: number;
  toastPosition: ToastPosition;
  toastAnimation: "slide" | "fade" | "none";
  notificationRadius: number;
}

export interface ThemeIconsConfig {
  size: number;
  strokeWidth: number;
  radius: number;
  hoverColorKey: ThemeColorKey;
  activeColorKey: ThemeColorKey;
  backgroundStyle: "none" | "surface" | "primary";
}

export interface ThemeLayoutConfig {
  contentMaxWidth: number;
  pagePadding: number;
  pagePaddingLg: number;
  sectionGap: number;
  gridGap: number;
  componentGap: number;
  verticalRhythm: number;
  sidebarPosition: SidebarPosition;
  dashboardColumns: number;
  borderIntensity: number;
  shadowIntensity: number;
  blurIntensity: number;
  surfaceElevation: number;
  backgroundTexture: BackgroundTexture;
  animationIntensity: number;
  transitionSpeed: number;
  hoverAnimation: HoverAnimation;
  pageTransition: "none" | "fade" | "slide";
  scrollbarStyle: "default" | "thin" | "hidden";
  focusAccessibility: boolean;
  reducedMotion: boolean;
}

export interface ThemeBuilderConfig {
  /** Schema version used by migration and import validation. */
  version: number;
  /** Sparse per-component, per-mode overrides owned by the Studio. */
  components: ComponentOverrideMap;
  themeName: string;
  appearance: ThemeAppearance;
  density: DensityPreset;
  cardPadding: number;
  cardRadius: number;
  cardOpacity: number;
  buttonRadius: number;
  controlHeight: number;
  showShadows: boolean;
  colors: Record<ThemeMode, ThemeColors>;
  buttons: ThemeButtonsConfig;
  cards: ThemeCardsConfig;
  sectionStyle: ThemeSectionStyleConfig;
  sidebar: ThemeSidebarConfig;
  header: ThemeHeaderConfig;
  typography: ThemeTypographyConfig;
  inputs: ThemeInputsConfig;
  tables: ThemeTablesConfig;
  overlays: ThemeOverlaysConfig;
  badges: ThemeBadgesConfig;
  icons: ThemeIconsConfig;
  layout: ThemeLayoutConfig;
  accessibility: ThemeAccessibilityConfig;
  designTokens: ThemeDesignTokensConfig;
  navigation: ThemeNavPreference[];
  sections: CustomSection[];
}

export interface SavedTheme {
  id: string;
  name: string;
  config: ThemeBuilderConfig;
  createdAt: number;
  favorite: boolean;
}

export interface ThemeLibrary {
  themes: SavedTheme[];
  recentIds: string[];
  /** Id of the saved or built-in preset applied on startup, when set. */
  defaultThemeId: string | null;
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const BUILT_IN_PRESET_ID_SET = new Set<string>(BUILT_IN_PRESET_IDS);

const n = SKYVIEW_TOKENS.color.neutral;
const t = SKYVIEW_TOKENS.color.teal;
const lightTheme = SKYVIEW_THEMES.light;
const darkTheme = SKYVIEW_THEMES.dark;
const WHITE = "#ffffff";

const LIGHT_COLORS: ThemeColors = {
  background: lightTheme.background,
  foreground: lightTheme.foreground,
  card: WHITE,
  surface: n[100],
  secondary: n[100],
  accent: lightTheme.primarySubtle,
  primary: lightTheme.primary,
  header: WHITE,
  navigation: WHITE,
  textSecondary: lightTheme.muted,
  muted: lightTheme.muted,
  border: lightTheme.border,
  divider: n[100],
  hover: n[100],
  active: t[50],
  focus: lightTheme.primary,
  selection: t[50],
  link: t[700],
  buttonPrimary: lightTheme.primary,
  buttonPrimaryText: lightTheme.onPrimary,
  buttonPrimaryHover: t[700],
  buttonSecondary: WHITE,
  buttonSecondaryText: lightTheme.foreground,
  buttonSuccess: SKYVIEW_TOKENS.color.success.light,
  buttonDanger: SKYVIEW_TOKENS.color.danger.light,
  buttonWarning: SKYVIEW_TOKENS.color.warning.light,
  buttonOutline: WHITE,
  buttonGhost: n[100],
  buttonBorder: lightTheme.border,
  buttonHover: n[100],
  buttonActive: n[200],
  buttonDisabled: n[200],
  cardBorder: lightTheme.border,
  cardTitle: lightTheme.foreground,
  cardDescription: lightTheme.muted,
  sectionBackground: lightTheme.background,
  sectionBorder: lightTheme.border,
  sectionTitle: lightTheme.foreground,
  sectionSubtitle: lightTheme.muted,
  sidebar: WHITE,
  sidebarForeground: lightTheme.foreground,
  sidebarMuted: lightTheme.muted,
  sidebarActive: t[50],
  sidebarBorder: n[500],
  sidebarIcon: lightTheme.muted,
  sidebarIndicator: lightTheme.primary,
  topbarText: lightTheme.muted,
  searchBackground: n[100],
  searchBorder: lightTheme.border,
  inputBackground: WHITE,
  inputText: lightTheme.foreground,
  inputPlaceholder: lightTheme.muted,
  inputBorder: lightTheme.border,
  inputFocus: lightTheme.primary,
  inputError: SKYVIEW_TOKENS.color.danger.light,
  inputSuccess: SKYVIEW_TOKENS.color.success.light,
  tableHeader: n[100],
  tableHeaderText: lightTheme.muted,
  tableBody: WHITE,
  tableAlt: lightTheme.background,
  tableHover: n[100],
  tableBorder: lightTheme.border,
  modalBackground: WHITE,
  backdrop: n[950],
  dropdownBackground: WHITE,
  tooltipBackground: lightTheme.foreground,
  tooltipText: WHITE,
  badgeSuccess: SKYVIEW_TOKENS.color.success.light,
  badgeWarning: SKYVIEW_TOKENS.color.warning.light,
  badgeDanger: SKYVIEW_TOKENS.color.danger.light,
  badgeInfo: SKYVIEW_TOKENS.color.info.light,
  badgeNeutral: lightTheme.muted,
  icon: lightTheme.muted,
  iconHover: lightTheme.foreground,
  iconActive: lightTheme.primary,
};

const DARK_COLORS: ThemeColors = {
  ...LIGHT_COLORS,
  background: darkTheme.background,
  foreground: darkTheme.foreground,
  card: darkTheme.card,
  surface: darkTheme.surface,
  secondary: n[800],
  accent: darkTheme.primarySubtle,
  primary: darkTheme.primary,
  header: darkTheme.card,
  navigation: darkTheme.card,
  textSecondary: darkTheme.muted,
  muted: darkTheme.muted,
  border: darkTheme.border,
  divider: n[800],
  hover: n[800],
  active: t[950],
  focus: darkTheme.primary,
  selection: t[950],
  link: t[200],
  buttonPrimary: darkTheme.primary,
  buttonPrimaryText: darkTheme.onPrimary,
  buttonPrimaryHover: t[200],
  buttonSecondary: n[800],
  buttonSecondaryText: darkTheme.foreground,
  buttonSuccess: SKYVIEW_TOKENS.color.success.dark,
  buttonDanger: SKYVIEW_TOKENS.color.danger.dark,
  buttonWarning: SKYVIEW_TOKENS.color.warning.dark,
  buttonOutline: darkTheme.card,
  buttonGhost: n[800],
  buttonBorder: darkTheme.border,
  buttonHover: n[700],
  buttonActive: n[700],
  buttonDisabled: n[700],
  cardBorder: darkTheme.border,
  cardTitle: darkTheme.foreground,
  cardDescription: darkTheme.muted,
  sectionBackground: darkTheme.background,
  sectionBorder: darkTheme.border,
  sectionTitle: darkTheme.foreground,
  sectionSubtitle: darkTheme.muted,
  sidebar: darkTheme.card,
  sidebarForeground: darkTheme.foreground,
  sidebarMuted: darkTheme.muted,
  sidebarActive: t[950],
  sidebarBorder: n[400],
  sidebarIcon: darkTheme.muted,
  sidebarIndicator: darkTheme.primary,
  topbarText: darkTheme.muted,
  searchBackground: n[800],
  searchBorder: n[700],
  inputBackground: darkTheme.card,
  inputText: darkTheme.foreground,
  inputPlaceholder: darkTheme.muted,
  inputBorder: darkTheme.border,
  inputFocus: darkTheme.primary,
  inputError: SKYVIEW_TOKENS.color.danger.dark,
  inputSuccess: SKYVIEW_TOKENS.color.success.dark,
  tableHeader: n[800],
  tableHeaderText: darkTheme.muted,
  tableBody: darkTheme.card,
  tableAlt: darkTheme.background,
  tableHover: n[700],
  tableBorder: darkTheme.border,
  modalBackground: darkTheme.card,
  backdrop: n[950],
  dropdownBackground: darkTheme.card,
  tooltipBackground: n[100],
  tooltipText: n[950],
  badgeSuccess: SKYVIEW_TOKENS.color.success.dark,
  badgeWarning: SKYVIEW_TOKENS.color.warning.dark,
  badgeDanger: SKYVIEW_TOKENS.color.danger.dark,
  badgeInfo: SKYVIEW_TOKENS.color.info.dark,
  badgeNeutral: darkTheme.muted,
  icon: darkTheme.muted,
  iconHover: darkTheme.foreground,
  iconActive: darkTheme.primary,
};

export const DEFAULT_THEME_BUILDER_CONFIG: ThemeBuilderConfig = {
  version: THEME_BUILDER_CONFIG_VERSION,
  components: {},
  themeName: "Balanced",
  appearance: "light",
  density: "comfortable",
  cardPadding: 20,
  cardRadius: 14,
  buttonRadius: 10,
  controlHeight: 40,
  showShadows: true,
  cardOpacity: 100,
  colors: { light: LIGHT_COLORS, dark: DARK_COLORS },
  buttons: {
    height: 40,
    paddingX: 16,
    fontSize: 14,
    fontWeight: 600,
    shadow: false,
    transitionMs: 150,
    iconGap: 8,
    uppercase: false,
  },
  cards: {
    borderWidth: 1,
    headerStyle: "plain",
    footerStyle: "plain",
    titleSize: 16,
    descriptionSize: 14,
    elevation: 1,
    hoverEffect: "none",
  },
  sectionStyle: {
    backgroundStyle: "surface",
    borderWidth: 1,
    align: "left",
    width: "full",
    divider: true,
    shadow: false,
    titleSize: 16,
    subtitleSize: 14,
  },
  sidebar: {
    width: 264,
    collapsedWidth: 76,
    itemHeight: 40,
    itemGap: 4,
    iconSize: 18,
    logoSize: 36,
    borderWidth: 1,
    shadow: false,
    indicatorWidth: 3,
    nestedIndent: 16,
    collapseAnimationMs: 200,
    typographySize: 14,
    typographyWeight: 500,
  },
  header: {
    height: 64,
    searchRadius: 10,
    alignment: "end",
    sticky: true,
    iconSize: 18,
    actionGap: 8,
    profileRadius: 999,
  },
  typography: {
    bodyFont: "inter",
    headingFont: "inter",
    baseSize: 14,
    h1: 26,
    h2: 22,
    h3: 18,
    h4: 16,
    h5: 14,
    h6: 12,
    bodySize: 14,
    smallSize: 12,
    weight: 400,
    headingWeight: 600,
    lineHeight: 1.5,
    letterSpacing: 0,
    textTransform: "none",
    headingColorKey: "foreground",
    paragraphColorKey: "textSecondary",
    linkWeight: 600,
    linkUnderline: false,
  },
  inputs: {
    radius: 10,
    height: 40,
    paddingX: 12,
    labelSize: 12,
    focusRingWidth: 2,
    disabledOpacity: 0.6,
    selectRadius: 10,
    checkboxSize: 16,
    switchWidth: 36,
    textareaMinHeight: 96,
  },
  tables: {
    headerSize: 12,
    cellPadding: 12,
    radius: 10,
    borderWidth: 1,
    shadow: false,
    emptyPadding: 24,
    paginationRadius: 10,
    sortIconSize: 14,
  },
  overlays: {
    modalWidth: 512,
    modalRadius: 16,
    modalShadow: true,
    backdropOpacity: 58,
    popupRadius: 12,
    tooltipRadius: 8,
    animationMs: 220,
  },
  badges: {
    radius: 999,
    paddingX: 8,
    paddingY: 2,
    fontSize: 12,
    toastPosition: "top-right",
    toastAnimation: "slide",
    notificationRadius: 12,
  },
  icons: {
    size: 18,
    strokeWidth: 2,
    radius: 8,
    hoverColorKey: "iconHover",
    activeColorKey: "iconActive",
    backgroundStyle: "none",
  },
  layout: {
    contentMaxWidth: 1600,
    pagePadding: 16,
    pagePaddingLg: 24,
    sectionGap: 20,
    gridGap: 16,
    componentGap: 8,
    verticalRhythm: 20,
    sidebarPosition: "left",
    dashboardColumns: 4,
    borderIntensity: 100,
    shadowIntensity: 100,
    blurIntensity: 0,
    surfaceElevation: 0,
    backgroundTexture: "flat",
    animationIntensity: 100,
    transitionSpeed: 150,
    hoverAnimation: "tint",
    pageTransition: "fade",
    scrollbarStyle: "thin",
    focusAccessibility: true,
    reducedMotion: false,
  },
  accessibility: {
    autoContrast: true,
    target: "AA",
    warnOnFail: true,
  },
  designTokens: {
    radiusScale: "custom",
    borderStyle: "solid",
    focusOffset: 2,
    anchorGutter: 2,
    mediaOverlay: {
      enabled: true,
      color: "#0f172a",
      opacity: 45,
    },
  },
  navigation: BUILTIN_NAV_KEYS.map((key) => ({ key, visible: true, label: "" })),
  sections: [],
};

export const DEFAULT_THEME_LIBRARY: ThemeLibrary = {
  themes: [],
  recentIds: [],
  defaultThemeId: "balanced",
};

/** Resolve the starred startup theme without letting it override mode authority. */
export function resolveStartupConfig(library: ThemeLibrary): ThemeBuilderConfig {
  const id = library.defaultThemeId;
  const base = cloneConfig(DEFAULT_THEME_BUILDER_CONFIG);
  if (!id) return base;
  const preset = THEME_PRESETS.find((entry) => entry.id === id);
  if (preset) return preset.create(base);
  const saved = library.themes.find((theme) => theme.id === id);
  return saved ? cloneConfig(saved.config) : base;
}

const ENUM_VALUES: Record<string, readonly string[]> = {
  appearance: ["light", "dark", "system", "auto"],
  density: ["compact", "comfortable", "spacious"],
  bodyFont: ["inter", "system", "tamil", "serif", "mono"],
  headingFont: ["inter", "system", "tamil", "serif", "mono"],
  textTransform: ["none", "uppercase", "capitalize"],
  sidebarPosition: ["left", "right"],
  backgroundTexture: ["flat", "soft", "tinted"],
  toastPosition: ["top-right", "top-center", "bottom-right", "bottom-left"],
  toastAnimation: ["slide", "fade", "none"],
  hoverAnimation: ["none", "tint", "border", "lift"],
  pageTransition: ["none", "fade", "slide"],
  scrollbarStyle: ["default", "thin", "hidden"],
  headerStyle: ["plain", "bordered", "tinted"],
  footerStyle: ["plain", "bordered", "tinted"],
  backgroundStyle: ["surface", "card", "transparent"],
  align: ["left", "center", "right", "start", "end"],
  width: ["full", "contained"],
  iconBackgroundStyle: ["none", "surface", "primary"],
  target: ["AA", "AAA"],
  radiusScale: ["none", "xs", "sm", "md", "lg", "xl", "custom"],
  borderStyle: ["solid", "dashed", "none"],
};

function cloneConfig(config: ThemeBuilderConfig): ThemeBuilderConfig {
  return JSON.parse(JSON.stringify(config)) as ThemeBuilderConfig;
}

function cloneLibrary(library: ThemeLibrary): ThemeLibrary {
  return JSON.parse(JSON.stringify(library)) as ThemeLibrary;
}

export function createSectionId(): string {
  const suffix =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `section-${Date.now().toString(36)}-${suffix}`;
}

function createThemeId(prefix = "theme"): string {
  const suffix =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${suffix}`;
}

function numberValue(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
  preserveDecimals = false
): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return fallback;
  const clamped = Math.min(max, Math.max(min, number));
  return preserveDecimals ? Math.round(clamped * 100) / 100 : Math.round(clamped);
}

function textValue(value: unknown, fallback = "", max = 200): string {
  return typeof value === "string" ? value.slice(0, max) : fallback;
}

function booleanValue(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function colorValue(value: unknown, fallback: string): string {
  return typeof value === "string" && HEX_COLOR.test(value) ? value.toLowerCase() : fallback;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function sanitizeByExample(value: unknown, example: unknown, path: string): unknown {
  if (typeof example === "number") {
    const key = path.split(".").pop();
    const isPercent =
      path.toLowerCase().endsWith("opacity") || path.endsWith("Intensity");
    const min = key === "dashboardColumns" ? 1 : 0;
    const max = isPercent ? 100 : key === "dashboardColumns" ? 6 : 2000;
    return numberValue(value, example, min, max, true);
  }
  if (typeof example === "boolean") return booleanValue(value, example);
  if (typeof example === "string") {
    if (HEX_COLOR.test(example)) return colorValue(value, example);
    const allowed = ENUM_VALUES[path.split(".").pop() ?? ""];
    if (allowed) return allowed.includes(String(value)) ? String(value) : example;
    return textValue(value, example, 120);
  }
  if (Array.isArray(example)) return value;
  if (example && typeof example === "object") {
    const raw = asRecord(value);
    const template = example as Record<string, unknown>;
    const output: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(template)) {
      output[key] = sanitizeByExample(raw[key], child, path ? `${path}.${key}` : key);
    }
    return output;
  }
  return value;
}

function sanitizeColors(value: unknown, mode: ThemeMode): ThemeColors {
  const defaults = DEFAULT_THEME_BUILDER_CONFIG.colors[mode];
  const raw = asRecord(value);
  const colors = {} as ThemeColors;
  COLOR_KEYS.forEach((key) => {
    colors[key] = colorValue(raw[key], defaults[key]);
  });
  return colors;
}

function sanitizeComponentProperties(
  componentId: ComponentId,
  value: unknown
): Record<string, ComponentThemeValue> {
  const raw = asRecord(value);
  const output: Record<string, ComponentThemeValue> = {};

  COMPONENT_BY_ID[componentId].properties.forEach((property) => {
    if (!(property.key in raw)) return;
    const candidate = raw[property.key];
    if (property.type === "number") {
      const fallback =
        typeof property.defaultValue === "number" ? property.defaultValue : 0;
      const min = property.min ?? 0;
      const max = property.max ?? 2000;
      const isPercent = property.unit === "%";
      output[property.key] = isPercent
        ? Math.min(100, Math.max(0, numberValue(candidate, fallback, min, max, true)))
        : numberValue(candidate, fallback, min, max, true);
      return;
    }
    if (property.type === "boolean") {
      output[property.key] = booleanValue(candidate, Boolean(property.defaultValue));
      return;
    }
    if (property.type === "select") {
      const allowed = property.options?.map((option) => option.value) ?? [];
      if (typeof candidate === "string" && allowed.includes(candidate)) {
        output[property.key] = candidate;
      }
      return;
    }
    if (typeof candidate === "string") {
      const value = candidate.trim();
      if (HEX_COLOR.test(value) || value === "transparent") {
        output[property.key] = value.toLowerCase();
      }
    }
  });

  return output;
}

function sanitizeComponentOverrides(value: unknown): ComponentOverrideMap {
  const raw = asRecord(value);
  const output: ComponentOverrideMap = {};

  COMPONENT_IDS.forEach((id) => {
    const modes = asRecord(raw[id]);
    const light = sanitizeComponentProperties(id, modes.light);
    const dark = sanitizeComponentProperties(id, modes.dark);
    if (Object.keys(light).length > 0 || Object.keys(dark).length > 0) {
      output[id] = { light, dark };
    }
  });

  return output;
}

function sanitizeNavigation(value: unknown): ThemeNavPreference[] {
  const saved = Array.isArray(value) ? value : [];
  const savedOrder = new Map<string, number>();
  const savedEntries = new Map<string, Record<string, unknown>>();

  saved.forEach((entry, index) => {
    const raw = asRecord(entry);
    const key = textValue(raw.key);
    if (!(BUILTIN_NAV_KEYS as readonly string[]).includes(key)) return;
    if (!savedOrder.has(key)) savedOrder.set(key, index);
    savedEntries.set(key, raw);
  });

  const preferences = BUILTIN_NAV_KEYS.map((key) => {
    const raw = savedEntries.get(key) ?? {};
    return {
      key,
      visible: key === "settings" ? true : booleanValue(raw.visible, true),
      label: textValue(raw.label, "", 80),
    };
  });

  return preferences.sort((left, right) => {
    const leftOrder = savedOrder.get(left.key) ?? BUILTIN_NAV_KEYS.indexOf(left.key);
    const rightOrder = savedOrder.get(right.key) ?? BUILTIN_NAV_KEYS.indexOf(right.key);
    return leftOrder - rightOrder;
  });
}

function sanitizeSections(value: unknown): CustomSection[] {
  if (!Array.isArray(value)) return [];
  const usedIds = new Set<string>();

  return value.slice(0, 12).flatMap((entry, index) => {
    const raw = asRecord(entry);
    const title = textValue(raw.title, "", 120);
    const body = textValue(raw.body, "", 500);
    const linkLabel = textValue(raw.linkLabel, "", 80);
    const href = textValue(raw.href, "", 200);
    if (!title.trim() && !body.trim() && !linkLabel.trim() && !href.trim()) return [];

    const requestedId = textValue(raw.id, "", 80).replace(/[^a-zA-Z0-9_-]/g, "");
    let id = requestedId || createSectionId();
    while (usedIds.has(id)) id = `${id}-${index}`;
    usedIds.add(id);

    return [
      {
        id,
        title,
        body,
        linkLabel,
        href,
        visible: booleanValue(raw.visible, true),
        showInNav: booleanValue(raw.showInNav, false),
      },
    ];
  });
}

export function sanitizeThemeBuilderConfig(value: unknown): ThemeBuilderConfig {
  const raw = asRecord(value);
  const defaults = DEFAULT_THEME_BUILDER_CONFIG;
  const sanitized = sanitizeByExample(raw, defaults, "") as ThemeBuilderConfig;

  return {
    ...sanitized,
    version: THEME_BUILDER_CONFIG_VERSION,
    components: sanitizeComponentOverrides(raw.components),
    themeName: textValue(raw.themeName, defaults.themeName, 80),
    colors: {
      light: sanitizeColors(asRecord(raw.colors).light, "light"),
      dark: sanitizeColors(asRecord(raw.colors).dark, "dark"),
    },
    navigation: sanitizeNavigation(raw.navigation),
    sections: sanitizeSections(raw.sections),
  };
}

function isStrictRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function matchesDefaultShape(value: unknown, example: unknown): boolean {
  if (Array.isArray(example)) return Array.isArray(value);
  if (isStrictRecord(example)) {
    if (!isStrictRecord(value)) return false;
    return Object.entries(example).every(
      ([key, child]) => key in value && matchesDefaultShape(value[key], child)
    );
  }
  if (typeof example === "number") {
    return typeof value === "number" && Number.isFinite(value);
  }
  if (typeof example === "boolean") return typeof value === "boolean";
  if (typeof example === "string") return typeof value === "string";
  return true;
}

const CONFIG_OBJECT_GROUPS = [
  "buttons",
  "cards",
  "sectionStyle",
  "sidebar",
  "header",
  "typography",
  "inputs",
  "tables",
  "overlays",
  "badges",
  "icons",
  "layout",
  "accessibility",
  "designTokens",
] as const;

function isValidComponentOverrideValue(
  componentId: ComponentId,
  key: string,
  value: unknown
): boolean {
  const property = getPropertyDefinition(componentId, key);
  if (!property) return false;
  if (property.type === "number") {
    return (
      typeof value === "number" &&
      Number.isFinite(value) &&
      value >= (property.min ?? 0) &&
      value <= (property.max ?? 2000)
    );
  }
  if (property.type === "boolean") return typeof value === "boolean";
  if (property.type === "select") {
    return typeof value === "string" && Boolean(property.options?.some((option) => option.value === value));
  }
  return typeof value === "string" && (HEX_COLOR.test(value) || value === "transparent");
}

/**
 * Strict import gate. Unlike `sanitizeThemeBuilderConfig`, this rejects partial
 * or unknown payloads instead of filling missing fields with defaults.
 */
export function validateThemeBuilderImport(value: unknown): ThemeBuilderConfig | null {
  if (!isStrictRecord(value)) return null;
  const candidate = isStrictRecord(value.config) ? value.config : value;
  const defaults = DEFAULT_THEME_BUILDER_CONFIG;

  if (candidate.version !== THEME_BUILDER_CONFIG_VERSION) return null;
  if (!Object.keys(defaults).every((key) => key in candidate)) return null;
  if (Object.keys(candidate).some((key) => !(key in defaults))) return null;
  if (typeof candidate.themeName !== "string") return null;
  if (!["light", "dark", "system", "auto"].includes(String(candidate.appearance))) return null;
  if (!ENUM_VALUES.density.includes(String(candidate.density))) return null;
  if (!Array.isArray(candidate.navigation) || !Array.isArray(candidate.sections)) return null;

  for (const group of CONFIG_OBJECT_GROUPS) {
    if (!matchesDefaultShape(candidate[group], defaults[group])) return null;
  }

  if (!isStrictRecord(candidate.colors)) return null;
  for (const mode of ["light", "dark"] as ThemeMode[]) {
    const colors = candidate.colors[mode];
    if (!isStrictRecord(colors)) return null;
    if (!COLOR_KEYS.every((key) => typeof colors[key] === "string" && HEX_COLOR.test(colors[key] as string))) {
      return null;
    }
  }

  if (!isStrictRecord(candidate.components)) return null;
  for (const [componentId, modes] of Object.entries(candidate.components)) {
    if (!COMPONENT_IDS.includes(componentId as ComponentId) || !isStrictRecord(modes)) return null;
    for (const mode of ["light", "dark"] as StudioMode[]) {
      if (!(mode in modes)) continue;
      const properties = modes[mode];
      if (!isStrictRecord(properties)) return null;
      for (const [key, propertyValue] of Object.entries(properties)) {
        if (!isValidComponentOverrideValue(componentId as ComponentId, key, propertyValue)) return null;
      }
    }
  }

  const sanitized = sanitizeThemeBuilderConfig(candidate);
  // `auto` is a legacy export alias. It is accepted for compatibility but never
  // persisted as a mode because themeStore owns light/dark/system.
  return {
    ...sanitized,
    appearance: sanitized.appearance === "auto" ? "system" : sanitized.appearance,
  };
}

function sanitizeSavedTheme(value: unknown): SavedTheme | null {
  const raw = asRecord(value);
  const id = textValue(raw.id);
  const name = textValue(raw.name, "Custom theme", 80);
  if (!id || !name.trim()) return null;
  return {
    id,
    name,
    config: sanitizeThemeBuilderConfig(raw.config),
    createdAt: numberValue(raw.createdAt, Date.now(), 0, Number.MAX_SAFE_INTEGER),
    favorite: booleanValue(raw.favorite, false),
  };
}

function sanitizeLibrary(value: unknown): ThemeLibrary {
  const raw = asRecord(value);
  const themes = Array.isArray(raw.themes)
    ? raw.themes.slice(0, 30).map(sanitizeSavedTheme).filter((item): item is SavedTheme => item !== null)
    : [];
  const validIds = new Set(themes.map((theme) => theme.id));
  const recentIds = Array.isArray(raw.recentIds)
    ? raw.recentIds.slice(0, 8).map(String).filter((id) => validIds.has(id))
    : [];
  const requestedDefault = typeof raw.defaultThemeId === "string" ? raw.defaultThemeId : null;
  const defaultThemeId =
    requestedDefault && (validIds.has(requestedDefault) || BUILT_IN_PRESET_ID_SET.has(requestedDefault))
      ? requestedDefault
      : DEFAULT_THEME_LIBRARY.defaultThemeId;
  return { themes, recentIds, defaultThemeId };
}

export const THEME_BUNDLE_VERSION = 1;
export const THEME_BUNDLE_APP = "skyview-theme-designer";

export interface ThemeBundle {
  bundleVersion: number;
  app: string;
  exportedAt: number;
  identity: { themeName: string };
  config: ThemeBuilderConfig;
  library: ThemeLibrary;
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

function validateSavedThemeStrict(value: unknown): SavedTheme | null {
  if (!isStrictRecord(value)) return null;
  if (!hasOnlyKeys(value, ["id", "name", "config", "createdAt", "favorite"])) return null;
  if (typeof value.id !== "string" || !value.id.trim()) return null;
  if (typeof value.name !== "string" || !value.name.trim()) return null;
  if (typeof value.createdAt !== "number" || !Number.isFinite(value.createdAt)) return null;
  if (typeof value.favorite !== "boolean") return null;
  const config = validateThemeBuilderImport(value.config);
  if (!config) return null;
  return {
    id: value.id.slice(0, 120),
    name: value.name.slice(0, 80),
    config,
    createdAt: value.createdAt,
    favorite: value.favorite,
  };
}

/** Strict counterpart of `sanitizeLibrary`, used by import and server sync. */
export function validateThemeLibraryStrict(value: unknown): ThemeLibrary | null {
  if (!isStrictRecord(value)) return null;
  if (!hasOnlyKeys(value, ["themes", "recentIds", "defaultThemeId"])) return null;
  if (!Array.isArray(value.themes) || value.themes.length > 30) return null;
  if (!Array.isArray(value.recentIds) || value.recentIds.length > 8) return null;

  const themes = value.themes.map(validateSavedThemeStrict);
  if (themes.some((theme) => theme === null)) return null;
  const saved = themes as SavedTheme[];
  const ids = new Set(saved.map((theme) => theme.id));
  if (ids.size !== saved.length) return null;
  if (value.recentIds.some((id) => typeof id !== "string" || !ids.has(id))) return null;

  const defaultThemeId = value.defaultThemeId;
  if (
    defaultThemeId !== null &&
    (typeof defaultThemeId !== "string" ||
      (!ids.has(defaultThemeId) && !BUILT_IN_PRESET_ID_SET.has(defaultThemeId)))
  ) {
    return null;
  }

  return {
    themes: saved,
    recentIds: value.recentIds as string[],
    defaultThemeId,
  };
}

/** Versioned, portable bundle: active config plus identity and library metadata. */
export function createThemeBundle(
  config: ThemeBuilderConfig,
  library: ThemeLibrary
): ThemeBundle {
  return {
    bundleVersion: THEME_BUNDLE_VERSION,
    app: THEME_BUNDLE_APP,
    exportedAt: Date.now(),
    identity: { themeName: config.themeName },
    config: cloneConfig(config),
    library: cloneLibrary(library),
  };
}

/**
 * Validates both the current bundle and the legacy `{ config }` export. Any
 * malformed library or identity metadata fails closed instead of being partly
 * applied.
 */
export function validateThemeBundle(
  value: unknown
): { config: ThemeBuilderConfig; library: ThemeLibrary } | null {
  if (!isStrictRecord(value)) return null;
  // `schema`/`version` are accepted because the server profile payload wraps the
  // same bundle; every other top-level key is rejected before any state changes.
  if (
    !hasOnlyKeys(value, [
      "bundleVersion",
      "app",
      "exportedAt",
      "identity",
      "config",
      "library",
      "schema",
      "version",
    ])
  ) {
    return null;
  }
  if ("schema" in value && value.schema !== THEME_PROFILE_SCHEMA) return null;
  if ("version" in value && value.version !== THEME_PROFILE_VERSION) return null;
  const config = validateThemeBuilderImport(value.config ?? value);
  if (!config) return null;
  if ("bundleVersion" in value && value.bundleVersion !== THEME_BUNDLE_VERSION) return null;
  if ("app" in value && value.app !== THEME_BUNDLE_APP) return null;
  if ("exportedAt" in value && (typeof value.exportedAt !== "number" || !Number.isFinite(value.exportedAt))) {
    return null;
  }
  if ("identity" in value) {
    if (!isStrictRecord(value.identity)) return null;
    if (!hasOnlyKeys(value.identity, ["themeName"])) return null;
    if (value.identity.themeName !== config.themeName) return null;
  }

  const library =
    "library" in value ? validateThemeLibraryStrict(value.library) : cloneLibrary(DEFAULT_THEME_LIBRARY);
  if (!library) return null;

  return { config, library };
}

function readConfig(): ThemeBuilderConfig {
  if (typeof window === "undefined") return cloneConfig(DEFAULT_THEME_BUILDER_CONFIG);
  try {
    const stored = window.localStorage.getItem(THEME_BUILDER_STORAGE_KEY);
    if (!stored) return cloneConfig(DEFAULT_THEME_BUILDER_CONFIG);
    const parsed = JSON.parse(stored) as unknown;
    const version = isStrictRecord(parsed) && typeof parsed.version === "number" ? parsed.version : 0;
    if (version > THEME_BUILDER_CONFIG_VERSION) return cloneConfig(DEFAULT_THEME_BUILDER_CONFIG);
    return sanitizeThemeBuilderConfig(parsed);
  } catch {
    return cloneConfig(DEFAULT_THEME_BUILDER_CONFIG);
  }
}

function readLibrary(): ThemeLibrary {
  if (typeof window === "undefined") return cloneLibrary(DEFAULT_THEME_LIBRARY);
  try {
    const stored = window.localStorage.getItem(THEME_BUILDER_LIBRARY_STORAGE_KEY);
    return stored
      ? sanitizeLibrary(JSON.parse(stored) as unknown)
      : cloneLibrary(DEFAULT_THEME_LIBRARY);
  } catch {
    return cloneLibrary(DEFAULT_THEME_LIBRARY);
  }
}

function writeConfig(config: ThemeBuilderConfig): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THEME_BUILDER_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Local preference persistence is best effort.
  }
}

function writeLibrary(library: ThemeLibrary): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THEME_BUILDER_LIBRARY_STORAGE_KEY, JSON.stringify(library));
  } catch {
    // Local preference persistence is best effort.
  }
}

interface ThemeProfileMeta {
  id: string | null;
  updatedAt: string | null;
}

function readProfileMeta(): ThemeProfileMeta {
  const fallback: ThemeProfileMeta = { id: null, updatedAt: null };
  if (typeof window === "undefined") return fallback;
  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(THEME_PROFILE_META_STORAGE_KEY) ?? "null"
    ) as unknown;
    if (!isStrictRecord(parsed)) return fallback;
    return {
      id: typeof parsed.id === "string" ? parsed.id : null,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : null,
    };
  } catch {
    return fallback;
  }
}

function writeProfileMeta(meta: ThemeProfileMeta): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THEME_PROFILE_META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Local preference persistence is best effort.
  }
}

/* --- Scoped theme config: cache helpers and partial-config algebra --------- */

interface ScopeVersionMeta {
  version: number;
  updatedAt: string;
}

const DEFAULT_THEME_SCOPE: ThemeConfigSelector = { scope: "global" };
const THEME_CONFIG_SCOPES = ["global", "module", "page", "component"] as const;
const THEME_SCOPE_ID = /^[A-Za-z0-9_.:-]+$/;

function readScopePreference(): ThemeConfigSelector {
  if (typeof window === "undefined") return { ...DEFAULT_THEME_SCOPE };
  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(THEME_SCOPE_STORAGE_KEY) ?? "null"
    ) as unknown;
    if (!isStrictRecord(parsed) || !THEME_CONFIG_SCOPES.includes(parsed.scope as ThemeConfigScope)) {
      return { ...DEFAULT_THEME_SCOPE };
    }
    const scope = parsed.scope as ThemeConfigSelector["scope"];
    const selector: ThemeConfigSelector = { scope };
    if (typeof parsed.moduleId === "string" && THEME_SCOPE_ID.test(parsed.moduleId)) {
      selector.moduleId = parsed.moduleId;
    }
    if (typeof parsed.pageKey === "string" && THEME_SCOPE_ID.test(parsed.pageKey)) {
      selector.pageKey = parsed.pageKey;
    }
    if (typeof parsed.componentId === "string" && THEME_SCOPE_ID.test(parsed.componentId)) {
      selector.componentId = parsed.componentId;
    }
    if (
      (scope !== "global" && scope !== "module" && !selector.pageKey) ||
      (scope === "module" && !selector.moduleId) ||
      (scope === "component" && !selector.componentId)
    ) {
      return { ...DEFAULT_THEME_SCOPE };
    }
    return selector;
  } catch {
    return { ...DEFAULT_THEME_SCOPE };
  }
}

function writeScopePreference(selector: ThemeConfigSelector): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THEME_SCOPE_STORAGE_KEY, JSON.stringify(selector));
  } catch {
    // Cache is best effort.
  }
}

function readScopeMeta(): Record<string, ScopeVersionMeta> {
  if (typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(THEME_SCOPE_META_STORAGE_KEY) ?? "null"
    ) as unknown;
    if (!isStrictRecord(parsed)) return {};
    const result: Record<string, ScopeVersionMeta> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (
        isStrictRecord(value) &&
        typeof value.version === "number" &&
        typeof value.updatedAt === "string"
      ) {
        result[key] = { version: value.version, updatedAt: value.updatedAt };
      }
    }
    return result;
  } catch {
    return {};
  }
}

function writeScopeMeta(meta: Record<string, ScopeVersionMeta>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THEME_SCOPE_META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Cache is best effort.
  }
}

function isPlainConfigObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** Apply a partial config patch over a base. `null` deletes a key. */
function applyConfigPatch(
  base: Record<string, unknown>,
  patch: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  const output: Record<string, unknown> = { ...base };
  if (!patch) return output;
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) {
      delete output[key];
    } else if (isPlainConfigObject(value) && isPlainConfigObject(output[key])) {
      output[key] = applyConfigPatch(output[key] as Record<string, unknown>, value);
    } else {
      output[key] = JSON.parse(JSON.stringify(value)) as unknown;
    }
  }
  return output;
}

/** Minimal patch that transforms `baseline` into `current` (null = deletion). */
function diffConfig(
  current: Record<string, unknown>,
  baseline: Record<string, unknown>,
): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  const keys = new Set([...Object.keys(current), ...Object.keys(baseline)]);
  for (const key of keys) {
    const hasCurrent = Object.prototype.hasOwnProperty.call(current, key);
    const hasBase = Object.prototype.hasOwnProperty.call(baseline, key);
    if (!hasCurrent) {
      output[key] = null;
    } else if (!hasBase) {
      output[key] = JSON.parse(JSON.stringify(current[key])) as unknown;
    } else {
      const a = current[key];
      const b = baseline[key];
      if (isPlainConfigObject(a) && isPlainConfigObject(b)) {
        const nested = diffConfig(a, b);
        if (Object.keys(nested).length > 0) output[key] = nested;
      } else if (JSON.stringify(a) !== JSON.stringify(b)) {
        output[key] = JSON.parse(JSON.stringify(a)) as unknown;
      }
    }
  }
  return output;
}

function configFromServer(
  source: Record<string, unknown> | undefined,
): ThemeBuilderConfig {
  const merged = applyConfigPatch(
    cloneConfig(DEFAULT_THEME_BUILDER_CONFIG) as unknown as Record<string, unknown>,
    source,
  );
  return sanitizeThemeBuilderConfig(merged);
}

function hasServerConfig(result: ThemeConfigResult): boolean {
  return (["global", "module", "page", "component"] as const).some(
    (name) => result.layers[name] !== null,
  );
}

function toRgb(hex: string): { r: number; g: number; b: number } {
  const value = HEX_COLOR.test(hex) ? hex : "#000000";
  return {
    r: Number.parseInt(value.slice(1, 3), 16),
    g: Number.parseInt(value.slice(3, 5), 16),
    b: Number.parseInt(value.slice(5, 7), 16),
  };
}

function rgba(hex: string, alpha: number): string {
  const { r, g, b } = toRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.min(1, Math.max(0, alpha))})`;
}

/**
 * Opaque tint: keeps the soft badge look without letting page content show
 * through alert and toast surfaces, which made their text hard to read.
 */
function solidTint(color: string, background: string, percent: number): string {
  return `color-mix(in srgb, ${color} ${percent}%, ${background})`;
}

function shiftHex(hex: string, amount: number): string {
  const { r, g, b } = toRgb(hex);
  const channel = (value: number) =>
    Math.round(Math.min(255, Math.max(0, value + amount * 255)))
      .toString(16)
      .padStart(2, "0");
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

/** Resolve a button text token against every state background it appears on. */
function accessibleButtonText(
  colors: ThemeColors,
  textKey: ThemeColorKey,
  target: ContrastTarget
): string {
  return autoFixThemeContrast(
    {
      [textKey]: colors[textKey],
      buttonPrimary: colors.buttonPrimary,
      buttonPrimaryHover: colors.buttonPrimaryHover,
      buttonSecondary: colors.buttonSecondary,
      buttonHover: colors.buttonHover,
      buttonActive: colors.buttonActive,
    },
    target,
    "text"
  ).colors[textKey];
}

function kebab(value: string): string {
  return value.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

const FONT_STACKS: Record<FontPreset, string> = {
  inter: '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
  system: 'system-ui, -apple-system, "Segoe UI", sans-serif',
  tamil: '"Noto Sans Tamil", "Inter", system-ui, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: '"SFMono-Regular", Consolas, "Liberation Mono", monospace',
};

function toastAnimationName(value: unknown): string {
  if (value === "fade") return "studioFadeIn";
  if (value === "slide") return "studioSlideIn";
  return "none";
}

/**
 * Bridge builder settings into the variables the shared UI actually consumes.
 * Each alias keeps a `--theme-*` fallback so unset values still follow the
 * design-system defaults. Data-attribute-driven settings are intentionally not
 * duplicated here because their root attributes are the real consumer.
 */
function consumedTokenAliases(source: ThemeBuilderConfig, toastAnimation: unknown): Record<string, string> {
  return {
    "--theme-section-radius": `${source.cardRadius}px`,
    "--theme-sidebar-shadow": source.sidebar.shadow ? "var(--shadow-sm-value)" : "none",
    "--theme-control-min-hit-area": `${source.controlHeight}px`,
    "--theme-toast-animation": toastAnimationName(toastAnimation),
    "--dropdown-background": "var(--theme-dropdown-bg, var(--card))",
    "--dropdown-radius": "var(--theme-popup-radius, var(--radius-lg))",
    "--select-radius": "var(--theme-select-radius, var(--radius-md))",
    "--table-radius": "var(--theme-table-radius, var(--radius-md))",
    "--textarea-min-height": "var(--theme-textarea-min-height, 6rem)",
    "--tooltip-radius": "var(--theme-tooltip-radius, var(--radius-md))",
    "--toast-animation": "var(--theme-toast-animation, studioSlideIn)",
    "--font-size-caption": "var(--theme-font-size-small, 0.6875rem)",
  };
}

/** Read one component property, falling back to the registry default. */
export function getComponentPropertyValue(
  source: ThemeBuilderConfig,
  componentId: ComponentId,
  mode: StudioMode,
  key: string
): ComponentThemeValue | undefined {
  const override = source.components?.[componentId]?.[mode]?.[key];
  if (override !== undefined) return override;
  return getPropertyDefinition(componentId, key)?.defaultValue;
}

export function hasComponentOverride(
  source: ThemeBuilderConfig,
  componentId: ComponentId,
  mode: StudioMode,
  key: string
): boolean {
  return source.components?.[componentId]?.[mode]?.[key] !== undefined;
}

/** CSS variables owned by one mode of the component override layer. */
export function collectComponentVariables(
  source: ThemeBuilderConfig,
  mode: StudioMode
): Record<string, string> {
  const variables: Record<string, string> = {};
  COMPONENT_IDS.forEach((componentId) => {
    const properties = source.components?.[componentId]?.[mode] ?? {};
    Object.entries(properties).forEach(([key, value]) => {
      const property = getPropertyDefinition(componentId, key);
      if (!property?.cssVar) return;
      variables[property.cssVar] = formatPropertyValue(property, value);
    });
  });
  return variables;
}

/** Data attributes owned by the component override layer. */
export function collectComponentAttributes(
  source: ThemeBuilderConfig,
  mode: StudioMode
): Record<string, string> {
  const attributes: Record<string, string> = {};
  COMPONENT_IDS.forEach((componentId) => {
    const properties = source.components?.[componentId]?.[mode] ?? {};
    Object.entries(properties).forEach(([key, value]) => {
      const property = getPropertyDefinition(componentId, key);
      if (!property?.attribute || typeof value !== "string") return;
      attributes[property.attribute] = value;
    });
  });
  return attributes;
}

const COMPONENT_CSS_VARIABLES = COMPONENT_IDS.flatMap((id) =>
  COMPONENT_BY_ID[id].properties
    .map((property) => property.cssVar)
    .filter((value): value is string => Boolean(value))
);

const COMPONENT_DATA_ATTRIBUTES = COMPONENT_IDS.flatMap((id) =>
  COMPONENT_BY_ID[id].properties
    .map((property) => property.attribute)
    .filter((value): value is string => Boolean(value))
);

function shadowTokens(source: ThemeBuilderConfig): Record<string, string> {
  const scale = source.layout.shadowIntensity / 100;
  if (!source.showShadows || scale <= 0) {
    return {
      "--shadow-card-value": "none",
      "--shadow-lift-value": "none",
      "--shadow-sm-value": "none",
      "--shadow-md-value": "none",
      "--shadow-lg-value": "none",
    };
  }
  if (scale === 1) return {};
  return {
    "--shadow-card-value": `0 1px 2px rgba(15,23,42,${0.05 * scale}), 0 8px 24px rgba(15,23,42,${0.06 * scale})`,
    "--shadow-lift-value": `0 12px 32px rgba(15,23,42,${0.12 * scale})`,
    "--shadow-sm-value": `0 1px 2px rgba(15,23,42,${0.06 * scale})`,
    "--shadow-md-value": `0 6px 16px rgba(15,23,42,${0.09 * scale})`,
    "--shadow-lg-value": `0 12px 32px rgba(15,23,42,${0.12 * scale})`,
  };
}

/** Remove component-scoped overrides written to an element by a previous mode. */
export function clearComponentOverrides(element: HTMLElement): void {
  COMPONENT_CSS_VARIABLES.forEach((name) => element.style.removeProperty(name));
  COMPONENT_DATA_ATTRIBUTES.forEach((name) => {
    const datasetKey = name.startsWith("data-") ? name.slice(5) : name;
    delete element.dataset[datasetKey.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())];
  });
}

/** Only variables the user actually edited — defaults must not shadow global aliases. */
function collectExplicitComponentVariables(
  overrides: ComponentOverrideMap,
  mode: StudioMode
): Record<string, string> {
  const variables: Record<string, string> = {};
  COMPONENTS.forEach((component) => {
    component.properties.forEach((property) => {
      if (!property.cssVar) return;
      const override = overrides[component.id]?.[mode]?.[property.key];
      if (override !== undefined) variables[property.cssVar] = formatPropertyValue(property, override);
    });
  });
  return variables;
}

/** Apply one mode's overrides to a target element. */
export function applyComponentOverrides(
  element: HTMLElement,
  source: ThemeBuilderConfig,
  mode: StudioMode,
  explicitOnly = false
): void {
  clearComponentOverrides(element);
  const variables = explicitOnly
    ? collectExplicitComponentVariables(source.components, mode)
    : collectResolvedComponentVariables(source.components, mode);
  Object.entries(variables).forEach(([name, value]) => {
    element.style.setProperty(name, value);
  });
  Object.entries(collectResolvedComponentAttributes(source.components, mode)).forEach(([name, value]) => {
    const datasetKey = name.startsWith("data-") ? name.slice(5) : name;
    element.dataset[datasetKey.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())] = value;
  });
}

/** Preview attributes include registry defaults so both modes are independent. */
export function getThemePreviewAttributes(
  source: ThemeBuilderConfig,
  mode: StudioMode
): Record<string, string> {
  return collectResolvedComponentAttributes(source.components, mode);
}

/**
 * Global tokens for one explicit mode. Used by the Studio preview surfaces so
 * a light/dark comparison is not affected by the app's active mode tokens on
 * `document.documentElement`.
 */
export function getThemePreviewVariables(
  source: ThemeBuilderConfig,
  mode: StudioMode
): Record<string, string> {
  const colors = source.colors[mode] ?? DEFAULT_THEME_BUILDER_CONFIG.colors[mode];
  const alpha = Math.min(1, Math.max(0.4, source.cardOpacity / 100));
  const variables: Record<string, string> = {};

  COLOR_KEYS.forEach((key) => {
    variables[`--theme-${kebab(key)}`] = colors[key];
  });
  variables["--background"] = rgba(colors.background, 1);
  variables["--foreground"] = colors.foreground;
  variables["--card"] = rgba(colors.card, alpha);
  variables["--surface"] = rgba(colors.surface, alpha);
  variables["--secondary-surface"] = rgba(colors.surface, alpha);
  variables["--divider"] = rgba(colors.divider, 1);
  variables["--border"] = rgba(colors.border, 1);
  variables["--primary"] = colors.primary;
  variables["--primary-hover"] = colors.buttonPrimaryHover || shiftHex(colors.primary, -0.08);
  variables["--primary-light"] = rgba(colors.accent, 0.55);
  variables["--accent"] = rgba(colors.accent, 0.75);
  variables["--primary-contrast"] = getAccessibleTextColor(colors.buttonPrimary, {
    preferred: colors.foreground,
  });
  variables["--muted"] = colors.muted;
  variables["--sidebar"] = colors.sidebar;
  variables["--sidebar-foreground"] = colors.sidebarForeground;
  variables["--sidebar-active"] = colors.sidebarActive;
  variables["--success"] = colors.badgeSuccess;
  variables["--success-bg"] = solidTint(colors.badgeSuccess, colors.background, 12);
  variables["--warning"] = colors.badgeWarning;
  variables["--warning-bg"] = solidTint(colors.badgeWarning, colors.background, 12);
  variables["--danger"] = colors.badgeDanger;
  variables["--danger-bg"] = solidTint(colors.badgeDanger, colors.background, 12);
  variables["--info"] = colors.badgeInfo;
  variables["--info-bg"] = solidTint(colors.badgeInfo, colors.background, 12);
  variables["--overlay"] = rgba(colors.backdrop, source.overlays.backdropOpacity / 100);
  variables["--theme-font-body"] = FONT_STACKS[source.typography.bodyFont];
  variables["--theme-font-heading"] = FONT_STACKS[source.typography.headingFont];
  variables["--theme-font-size-body"] = `${source.typography.bodySize}px`;
  variables["--theme-density-scale"] =
    source.density === "compact" ? "0.85" : source.density === "spacious" ? "1.18" : "1";
  const toastAnimation =
    source.components?.toast?.[mode]?.animation ?? source.badges.toastAnimation;

  return {
    ...variables,
    ...consumedTokenAliases(source, toastAnimation),
    ...shadowTokens(source),
    ...collectResolvedComponentVariables(source.components, mode),
  };
}

/** Applies the builder configuration to the existing global design tokens. */
export function applyThemeBuilder(config: ThemeBuilderConfig, resolvedTheme: ThemeMode): void {
  if (typeof document === "undefined") return;

  const root = document.documentElement;
  const style = root.style;
  const set = (name: string, value: string) => style.setProperty(name, value);
  // Mode authority lives in themeStore; this function only paints tokens for
  // the mode that the authority already resolved.
  const builderTheme = resolvedTheme;
  const colors = config.colors[builderTheme] ?? DEFAULT_THEME_BUILDER_CONFIG.colors[builderTheme];
  const alpha = Math.min(1, Math.max(0.4, config.cardOpacity / 100));

  COLOR_KEYS.forEach((key) => set(`--theme-${kebab(key)}`, colors[key]));

  set("--background", rgba(colors.background, 1));
  set("--foreground", colors.foreground);
  set("--card", rgba(colors.card, alpha));
  set("--surface", rgba(colors.surface, alpha));
  set("--secondary-surface", rgba(colors.surface, alpha));
  set("--divider", rgba(colors.divider, 1));
  set("--border", rgba(colors.border, 1));
  set("--primary", colors.primary);
  set("--primary-hover", colors.buttonPrimaryHover || shiftHex(colors.primary, -0.08));
  set("--primary-light", rgba(colors.accent, 0.55));
  set("--accent", rgba(colors.accent, 0.75));
  set("--primary-contrast", getAccessibleTextColor(colors.buttonPrimary, { preferred: colors.foreground }));
  set("--muted", colors.muted);
  set("--subtle", rgba(colors.muted, 0.75));
  set("--sidebar", colors.sidebar);
  set("--sidebar-foreground", colors.sidebarForeground);
  set("--sidebar-muted", colors.sidebarMuted);
  set("--sidebar-active", colors.sidebarActive);
  set("--sidebar-border", colors.sidebarBorder);
  set("--overlay", rgba(colors.backdrop, config.overlays.backdropOpacity / 100));

  set("--success", colors.badgeSuccess);
  set("--success-bg", solidTint(colors.badgeSuccess, colors.background, 12));
  set("--warning", colors.badgeWarning);
  set("--warning-bg", solidTint(colors.badgeWarning, colors.background, 12));
  set("--danger", colors.badgeDanger);
  set("--danger-bg", solidTint(colors.badgeDanger, colors.background, 12));
  set("--info", colors.badgeInfo);
  set("--info-bg", solidTint(colors.badgeInfo, colors.background, 12));
  set("--theme-input-error", colors.inputError);
  set("--theme-input-success", colors.inputSuccess);
  set("--theme-table-header-bg", colors.tableHeader);
  set("--theme-table-header-fg", colors.tableHeaderText);
  set("--theme-table-body-bg", colors.tableBody);
  set("--theme-table-alt-bg", colors.tableAlt);
  set("--theme-table-hover-bg", colors.tableHover);
  set("--theme-table-border-color", colors.tableBorder);
  set("--theme-input-bg", colors.inputBackground);
  set("--theme-input-fg", colors.inputText);
  set("--theme-input-placeholder", colors.inputPlaceholder);
  set("--theme-input-border-color", colors.inputBorder);
  set("--theme-input-focus-color", colors.inputFocus);
  set("--theme-search-border", colors.searchBorder);
  set("--theme-topbar-color", colors.topbarText);
  set("--theme-header-bg", colors.header);
  set("--theme-navigation-bg", colors.navigation);
  set("--theme-modal-bg", colors.modalBackground);
  set("--theme-dropdown-bg", colors.dropdownBackground);
  set("--theme-tooltip-bg", colors.tooltipBackground);
  set("--theme-tooltip-fg", colors.tooltipText);
  set("--theme-badge-neutral", colors.badgeNeutral);
  set("--theme-card-border-color", colors.cardBorder);
  set("--theme-card-title-color", colors.cardTitle);
  set("--theme-card-description-color", colors.cardDescription);
  set("--theme-sidebar-icon-color", colors.sidebarIcon);
  set("--theme-sidebar-indicator-color", colors.sidebarIndicator);
  set("--theme-section-bg", config.sectionStyle.backgroundStyle === "card" ? colors.card : config.sectionStyle.backgroundStyle === "transparent" ? "transparent" : colors.sectionBackground);
  set("--theme-section-border-color", colors.sectionBorder);
  set("--theme-section-title-color", colors.sectionTitle);
  set("--theme-section-subtitle-color", colors.sectionSubtitle);
  set("--theme-section-border-width", `${config.sectionStyle.borderWidth}px`);
  set("--theme-section-title-size", `${config.sectionStyle.titleSize}px`);
  set("--theme-section-subtitle-size", `${config.sectionStyle.subtitleSize}px`);
  set("--theme-section-align", config.sectionStyle.align);
  set("--theme-card-shadow", config.cards.elevation > 0 ? "var(--shadow-card-value)" : "none");
  set("--theme-modal-shadow", config.overlays.modalShadow ? "var(--shadow-lift-value)" : "none");
  set("--theme-table-shadow", config.tables.shadow ? "var(--shadow-sm-value)" : "none");

  const densityScale = config.density === "compact" ? 0.85 : config.density === "spacious" ? 1.18 : 1;
  set("--theme-density-scale", String(densityScale));

  set("--theme-font-body", FONT_STACKS[config.typography.bodyFont]);
  set("--theme-font-heading", FONT_STACKS[config.typography.headingFont]);
  set("--theme-font-size-h1", `${config.typography.h1}px`);
  set("--theme-font-size-h2", `${config.typography.h2}px`);
  set("--theme-font-size-h3", `${config.typography.h3}px`);
  set("--theme-font-size-h4", `${config.typography.h4}px`);
  set("--theme-font-size-h5", `${config.typography.h5}px`);
  set("--theme-font-size-h6", `${config.typography.h6}px`);
  set("--theme-font-size-body", `${config.typography.bodySize}px`);
  set("--theme-font-size-small", `${config.typography.smallSize}px`);
  set("--theme-font-weight", String(config.typography.weight));
  set("--theme-font-weight-heading", String(config.typography.headingWeight));
  set("--theme-line-height", String(config.typography.lineHeight));
  set("--theme-letter-spacing", `${config.typography.letterSpacing}px`);
  set("--theme-text-transform", config.typography.textTransform);
  set("--theme-heading-color", colors[config.typography.headingColorKey]);
  set("--theme-paragraph-color", colors[config.typography.paragraphColorKey]);
  set("--theme-link-weight", String(config.typography.linkWeight));
  set("--theme-link-decoration", config.typography.linkUnderline ? "underline" : "none");

  set("--theme-card-padding", `${config.cardPadding}px`);
  set("--theme-card-radius", `${config.cardRadius}px`);
  set("--theme-card-border-width", `${config.cards.borderWidth}px`);
  set("--theme-card-title-size", `${config.cards.titleSize}px`);
  set("--theme-card-description-size", `${config.cards.descriptionSize}px`);
  set("--theme-button-radius", `${config.buttonRadius}px`);
  set("--theme-control-height", `${config.controlHeight}px`);
  set("--theme-button-height", `${config.buttons.height}px`);
  set("--theme-button-padding-x", `${config.buttons.paddingX}px`);
  set("--theme-button-font-size", `${config.buttons.fontSize}px`);
  set("--theme-button-font-weight", String(config.buttons.fontWeight));
  set("--theme-button-transition-ms", `${config.buttons.transitionMs}ms`);
  set("--theme-button-icon-gap", `${config.buttons.iconGap}px`);
  set("--theme-button-text-transform", config.buttons.uppercase ? "uppercase" : "none");
  set("--theme-button-shadow", config.buttons.shadow ? "var(--shadow-sm-value)" : "none");
  if (config.accessibility.autoContrast) {
    const target = config.accessibility.target;
    set("--theme-button-primary-text", accessibleButtonText(colors, "buttonPrimaryText", target));
    set("--theme-button-secondary-text", accessibleButtonText(colors, "buttonSecondaryText", target));
    set(
      "--theme-button-danger-text",
      getAccessibleTextColor(colors.buttonDanger, { target: target === "AAA" ? 7 : 4.5 })
    );
  } else {
    // Manual mode: honour the stored tokens exactly, but still give the
    // browser a readable fallback for state buttons that have no token.
    set("--theme-button-primary-text", colors.buttonPrimaryText);
    set("--theme-button-secondary-text", colors.buttonSecondaryText);
  }
  // These legacy names are retained only as aliases of the real toast tokens.
  set("--theme-button-success-text", "var(--toast-success-text)");
  set("--theme-button-warning-text", "var(--toast-warning-text)");
  set("--theme-focus-offset", `${config.designTokens.focusOffset}px`);
  set("--theme-anchor-gutter", `${config.designTokens.anchorGutter}px`);
  set("--theme-border-style", config.designTokens.borderStyle);
  if (config.designTokens.radiusScale !== "custom") {
    const radius = `${RADIUS_SCALE_VALUES[config.designTokens.radiusScale]}px`;
    set("--radius-sm", radius);
    set("--radius-md", radius);
    set("--radius-lg", radius);
    set("--radius-xl", radius);
  } else {
    // A previous preset may have painted a fixed scale inline. Let the token
    // stylesheet own the custom scale again.
    ["--radius-sm", "--radius-md", "--radius-lg", "--radius-xl"].forEach((name) =>
      style.removeProperty(name),
    );
  }

  set("--theme-page-padding", `${config.layout.pagePadding}px`);
  set("--theme-page-padding-lg", `${config.layout.pagePaddingLg}px`);
  set("--theme-section-gap", `${config.layout.sectionGap}px`);
  set("--theme-grid-gap", `${config.layout.gridGap}px`);
  set("--theme-component-gap", `${config.layout.componentGap}px`);
  set("--theme-content-max-width", `${config.layout.contentMaxWidth}px`);
  set("--theme-sidebar-item-height", `${config.sidebar.itemHeight}px`);
  set("--theme-sidebar-item-gap", `${config.sidebar.itemGap}px`);
  set("--theme-sidebar-icon-size", `${config.sidebar.iconSize}px`);
  set("--theme-sidebar-logo-size", `${config.sidebar.logoSize}px`);
  set("--theme-sidebar-border-width", `${config.sidebar.borderWidth}px`);
  set("--theme-sidebar-indicator-width", `${config.sidebar.indicatorWidth}px`);
  set("--theme-sidebar-nested-indent", `${config.sidebar.nestedIndent}px`);
  set("--theme-sidebar-font-size", `${config.sidebar.typographySize}px`);
  set("--theme-sidebar-font-weight", String(config.sidebar.typographyWeight));
  set("--theme-header-height", `${config.header.height}px`);
  set("--theme-header-icon-size", `${config.header.iconSize}px`);
  set("--theme-input-radius", `${config.inputs.radius}px`);
  set("--theme-input-height", `${config.inputs.height}px`);
  set("--theme-input-padding-x", `${config.inputs.paddingX}px`);
  set("--theme-label-size", `${config.inputs.labelSize}px`);
  set("--theme-focus-ring-width", `${config.inputs.focusRingWidth}px`);
  set("--theme-disabled-opacity", String(config.inputs.disabledOpacity));
  set("--theme-select-radius", `${config.inputs.selectRadius}px`);
  set("--theme-checkbox-size", `${config.inputs.checkboxSize}px`);
  set("--theme-switch-width", `${config.inputs.switchWidth}px`);
  set("--theme-textarea-min-height", `${config.inputs.textareaMinHeight}px`);
  set("--theme-table-header-size", `${config.tables.headerSize}px`);
  set("--theme-table-cell-padding", `${config.tables.cellPadding}px`);
  set("--theme-table-radius", `${config.tables.radius}px`);
  set("--theme-table-sort-icon-size", `${config.tables.sortIconSize}px`);
  set("--theme-modal-width", `${config.overlays.modalWidth}px`);
  set("--theme-modal-radius", `${config.overlays.modalRadius}px`);
  set("--theme-popup-radius", `${config.overlays.popupRadius}px`);
  set("--theme-tooltip-radius", `${config.overlays.tooltipRadius}px`);
  set("--theme-badge-radius", `${config.badges.radius}px`);
  set("--theme-badge-padding-x", `${config.badges.paddingX}px`);
  set("--theme-badge-padding-y", `${config.badges.paddingY}px`);
  set("--theme-badge-font-size", `${config.badges.fontSize}px`);
  set("--theme-notification-radius", `${config.badges.notificationRadius}px`);
  set("--theme-icon-size", `${config.icons.size}px`);
  set("--theme-icon-stroke", String(config.icons.strokeWidth));
  set("--theme-icon-color", colors.icon);
  set("--theme-icon-hover-color", colors[config.icons.hoverColorKey]);
  set("--theme-icon-active-color", colors[config.icons.activeColorKey]);
  set("--theme-transition-speed", `${config.layout.transitionSpeed}ms`);

  root.dataset.sidebarPosition = config.layout.sidebarPosition;
  root.dataset.density = config.density;
  root.dataset.reducedMotion = config.layout.reducedMotion ? "true" : "false";
  root.dataset.focusMode = config.layout.focusAccessibility ? "true" : "false";
  root.dataset.stickyHeader = config.header.sticky ? "true" : "false";
  root.dataset.headerAlignment = config.header.alignment;
  root.dataset.sectionWidth = config.sectionStyle.width;
  root.dataset.backgroundTexture = config.layout.backgroundTexture;
  root.dataset.scrollbarStyle = config.layout.scrollbarStyle;
  root.dataset.hoverAnimation = config.layout.hoverAnimation;
  root.dataset.pageTransition = config.layout.pageTransition;
  root.dataset.builderAppearance = "delegated-to-theme-store";

  const toastAnimation =
    config.components?.toast?.[builderTheme]?.animation ?? config.badges.toastAnimation;
  Object.entries(consumedTokenAliases(config, toastAnimation)).forEach(([name, value]) =>
    set(name, value)
  );

  // Component overrides must be painted LAST. Several component variables share
  // a name with an alias token; painting aliases afterwards silently discards
  // the designer's per-component edits on every production page.
  applyComponentOverrides(root, config, builderTheme, true);
  const componentAttributes = collectResolvedComponentAttributes(config.components, builderTheme);
  root.dataset.toastPosition =
    componentAttributes["data-toast-position"] ?? config.badges.toastPosition;

  const shadowScale = config.layout.shadowIntensity / 100;
  if (config.showShadows && shadowScale > 0) {
    [
      "--shadow-card-value",
      "--shadow-lift-value",
      "--shadow-sm-value",
      "--shadow-md-value",
      "--shadow-lg-value",
    ].forEach((name) => style.removeProperty(name));
    if (shadowScale !== 1) {
      set("--shadow-card-value", `0 1px 2px rgba(15,23,42,${0.05 * shadowScale}), 0 8px 24px rgba(15,23,42,${0.06 * shadowScale})`);
      set("--shadow-lift-value", `0 12px 32px rgba(15,23,42,${0.12 * shadowScale})`);
      set("--shadow-sm-value", `0 1px 2px rgba(15,23,42,${0.06 * shadowScale})`);
      set("--shadow-md-value", `0 6px 16px rgba(15,23,42,${0.09 * shadowScale})`);
      set("--shadow-lg-value", `0 12px 32px rgba(15,23,42,${0.12 * shadowScale})`);
    }
  } else {
    ["--shadow-card-value", "--shadow-lift-value", "--shadow-sm-value", "--shadow-md-value", "--shadow-lg-value"].forEach(
      (name) => set(name, "none")
    );
  }
}

export function safeInternalHref(href: string): string | null {
  const value = href.trim();
  if (!value || !value.startsWith("/") || value.startsWith("//")) return null;
  return value;
}

export function setThemeBuilderValue(
  source: ThemeBuilderConfig,
  path: string,
  value: unknown
): ThemeBuilderConfig {
  const next = cloneConfig(source);
  const segments = path.split(".");
  let cursor: Record<string, unknown> = next as unknown as Record<string, unknown>;
  segments.slice(0, -1).forEach((segment) => {
    const child = cursor[segment];
    if (child && typeof child === "object") cursor = child as Record<string, unknown>;
  });
  cursor[segments[segments.length - 1]] = value;
  return next;
}

export function getThemeBuilderValue(source: ThemeBuilderConfig, path: string): unknown {
  return path.split(".").reduce<unknown>((value, segment) => {
    if (value && typeof value === "object" && segment in value) {
      return (value as Record<string, unknown>)[segment];
    }
    return undefined;
  }, source);
}

export type ThemeProfileStatus = "local" | "loading" | "server" | "saving" | "error";

interface ThemeBuilderState {
  config: ThemeBuilderConfig;
  previewConfig: ThemeBuilderConfig | null;
  previewLibrary: ThemeLibrary | null;
  library: ThemeLibrary;
  hydrated: boolean;
  autoSave: boolean;
  dirty: boolean;
  past: ThemeBuilderConfig[];
  future: ThemeBuilderConfig[];
  profileStatus: ThemeProfileStatus;
  profileMessage: string | null;
  profileId: string | null;
  profileUpdatedAt: string | null;
  /** Scope currently being edited (server is authoritative for its config). */
  themeScope: ThemeConfigSelector;
  /** Effective config of the lower layers, used to compute partial writes. */
  scopeBaseline: ThemeBuilderConfig | null;
  scopeMeta: Record<string, { version: number; updatedAt: string }>;
  serverReady: boolean;
  themeConfigStatus: ThemeProfileStatus;
  themeConfigMessage: string | null;
  editRevision: number;
  hydrate: () => void;
  /** Fetch server config first; localStorage is only a cache/offline fallback. */
  hydrateFromServer: (force?: boolean) => Promise<boolean>;
  setThemeScope: (selector: ThemeConfigSelector) => Promise<boolean>;
  saveThemeScope: (expectedVersion?: number) => Promise<boolean>;
  resetThemeScope: () => Promise<boolean>;
  reloadThemeScope: () => Promise<boolean>;
  loadSharedProfile: () => Promise<boolean>;
  saveSharedProfile: () => Promise<boolean>;
  beginPreview: (config: ThemeBuilderConfig, library?: ThemeLibrary) => void;
  endPreview: () => void;
  update: (updater: (config: ThemeBuilderConfig) => ThemeBuilderConfig) => void;
  reset: () => void;
  resetField: (path: string) => void;
  /** Studio: write one component property for one mode. */
  setComponentProperty: (
    componentId: ComponentId,
    propertyKey: string,
    mode: StudioMode,
    value: ComponentThemeValue
  ) => void;
  /** Studio: remove one property override, optionally from both modes. */
  resetComponentProperty: (
    componentId: ComponentId,
    propertyKey: string,
    mode?: StudioMode | "both"
  ) => void;
  /** Studio: reset every override for one component, optionally one mode. */
  resetComponent: (componentId: ComponentId, mode?: StudioMode | "both") => void;
  /** Studio: copy one mode's component settings to the other mode. */
  copyComponentMode: (componentId: ComponentId, from: StudioMode, to: StudioMode) => void;
  /** Apply a built-in starting point. */
  applyPreset: (presetId: BuiltInPresetId) => void;
  /** Set the startup theme for the current user. */
  setDefaultTheme: (id: string | null) => void;
  undo: () => void;
  redo: () => void;
  setAutoSave: (value: boolean) => void;
  persist: () => void;
  applyRadiusScale: (scale: RadiusScale | "custom") => void;
  /** Delegate light/dark/system preference to the shared theme store. */
  setAppearance: (appearance: ThemeAppearance) => void;
  /** Set one colour token, revalidating related foregrounds when it is a surface. */
  setColor: (mode: ThemeMode, key: ThemeColorKey, value: string) => void;
  /** Minimally adjust failing foreground tokens to meet the WCAG target. */
  fixContrast: (scope?: "text" | "all", mode?: ThemeMode) => void;
  saveTheme: (name: string) => string | null;
  applySavedTheme: (id: string) => void;
  duplicateTheme: (id: string) => void;
  renameTheme: (id: string, name: string) => void;
  deleteTheme: (id: string) => void;
  toggleFavorite: (id: string) => void;
  importConfig: (json: string) => boolean;
  exportConfig: () => string;
}

const HISTORY_LIMIT = 60;

/** Serialized so `expectedVersion` is always read from the latest state. */
let scopedSaveQueue: Promise<boolean> = Promise.resolve(true);

export const useThemeBuilderStore = create<ThemeBuilderState>((set, get) => {
  const authorityMode = (): Theme => useThemeStore.getState().theme;

  const performScopedSave = async (
    selector: ThemeConfigSelector,
    source: ThemeBuilderConfig,
    baseline: ThemeBuilderConfig | null,
    expectedVersion?: number,
  ): Promise<boolean> => {
    if (!baseline || !get().serverReady || !canManageThemeProfiles()) return false;
    const patch = diffConfig(
      source as unknown as Record<string, unknown>,
      baseline as unknown as Record<string, unknown>,
    );
    if (Object.keys(patch).length === 0) return true;
    const key = themeConfigScopeKey(selector);
    set({ themeConfigStatus: "saving", themeConfigMessage: null });
    try {
      const record = await saveThemeConfig({
        ...selector,
        value: patch,
        expectedVersion: expectedVersion ?? get().scopeMeta[key]?.version ?? 0,
      });
      const nextBaseline = applyConfigPatch(
        baseline as unknown as Record<string, unknown>,
        patch,
      ) as unknown as ThemeBuilderConfig;
      set((current) => ({
        scopeBaseline: nextBaseline,
        scopeMeta: {
          ...current.scopeMeta,
          [record.key]: { version: record.version, updatedAt: record.updatedAt },
        },
        themeConfigStatus: "server",
        themeConfigMessage: `Theme config saved (${selector.scope}).`,
      }));
      writeScopeMeta(get().scopeMeta);
      return true;
    } catch (error) {
      set({
        themeConfigStatus: "error",
        themeConfigMessage:
          error instanceof Error ? error.message : "Could not save the scoped theme config.",
      });
      return false;
    }
  };

  const enqueueScopedSave = (
    selector: ThemeConfigSelector,
    source: ThemeBuilderConfig,
    baseline: ThemeBuilderConfig | null,
    expectedVersion?: number,
  ): Promise<boolean> => {
    scopedSaveQueue = scopedSaveQueue
      .catch(() => false)
      .then(() => performScopedSave(selector, source, baseline, expectedVersion));
    return scopedSaveQueue;
  };

  const applyServerConfig = (result: ThemeConfigResult, replaceConfig: boolean): void => {
    const config = configFromServer(result.effective);
    const baseline = configFromServer(result.layers.inherited);
    const meta = { ...get().scopeMeta };
    for (const scope of THEME_CONFIG_SCOPES) {
      const key = result.layers.keys[scope];
      const envelope = result.layers[scope];
      if (envelope) meta[key] = { version: envelope.version, updatedAt: envelope.updatedAt };
      else if (key) delete meta[key];
    }
    writeScopeMeta(meta);
    if (replaceConfig) {
      const next = { ...config, appearance: authorityMode() };
      writeConfig(next);
      set({
        config: next,
        scopeBaseline: baseline,
        scopeMeta: meta,
        serverReady: true,
        themeConfigStatus: "server",
        themeConfigMessage: null,
      });
    } else {
      set({ scopeBaseline: baseline, scopeMeta: meta, serverReady: true });
    }
  };

  const commit = (next: ThemeBuilderConfig, recordHistory = true) => {
    const state = get();
    const sanitized = sanitizeThemeBuilderConfig(next);
    // Appearance is derived metadata: the shared store is the only owner.
    const current = { ...sanitized, appearance: authorityMode() };
    if (state.autoSave) writeConfig(current);
    set({
      config: current,
      previewConfig: null,
      previewLibrary: null,
      dirty: !state.autoSave,
      past: recordHistory ? [...state.past, state.config].slice(-HISTORY_LIMIT) : state.past,
      future: recordHistory ? [] : state.future,
      editRevision: state.editRevision + 1,
    });
    if (state.autoSave) {
      void enqueueScopedSave(state.themeScope, current, state.scopeBaseline);
    }
  };

  /** Apply a config that explicitly carries a light/dark/system preference. */
  const commitWithAppearance = (next: ThemeBuilderConfig, recordHistory = true) => {
    const sanitized = sanitizeThemeBuilderConfig(next);
    const requested = normalizeThemeAppearance(sanitized.appearance);
    if (requested === "light" || requested === "dark" || requested === "system") {
      if (useThemeStore.getState().theme !== requested) {
        useThemeStore.getState().setTheme(requested);
      }
    }
    commit(sanitized, recordHistory);
  };

  const commitLibrary = (library: ThemeLibrary) => {
    writeLibrary(library);
    set({ library });
  };

  return {
    config: cloneConfig(DEFAULT_THEME_BUILDER_CONFIG),
    previewConfig: null,
    previewLibrary: null,
    library: cloneLibrary(DEFAULT_THEME_LIBRARY),
    hydrated: false,
    autoSave: true,
    dirty: false,
    past: [],
    future: [],
    profileStatus: "local",
    profileMessage: null,
    profileId: readProfileMeta().id,
    profileUpdatedAt: readProfileMeta().updatedAt,
    themeScope: readScopePreference(),
    scopeBaseline: null,
    scopeMeta: readScopeMeta(),
    serverReady: false,
    themeConfigStatus: "local",
    themeConfigMessage: null,
    editRevision: 0,
    hydrate: () => {
      if (get().hydrated) return;
      const library = readLibrary();
      // The cached config gives the first paint a stable value; the server
      // response below is authoritative and replaces it as soon as it arrives.
      const stored =
        typeof window !== "undefined" &&
        window.localStorage.getItem(THEME_BUILDER_STORAGE_KEY) !== null
          ? readConfig()
          : resolveStartupConfig(library);
      const authority = readThemePreference();
      set({
        config: { ...stored, appearance: authority },
        library,
        hydrated: true,
      });
      void get().hydrateFromServer();
    },
    hydrateFromServer: async (force = false) => {
      if (!canManageThemeProfiles()) {
        set({
          themeConfigStatus: "local",
          themeConfigMessage: "Scoped theme config needs settings.manage.",
        });
        return false;
      }
      if (!force && get().serverReady) return true;
      if (get().themeConfigStatus === "loading") return false;
      const revision = get().editRevision;
      set({ themeConfigStatus: "loading", themeConfigMessage: null });
      try {
        const result = await fetchThemeConfig(get().themeScope);
        if (hasServerConfig(result)) {
          if (force || get().editRevision === revision) {
            applyServerConfig(result, true);
          } else {
            applyServerConfig(result, false);
            set({
              themeConfigStatus: "local",
              themeConfigMessage: "Server theme config loaded; local edits were kept.",
            });
          }
        } else {
          // No server rows yet: keep the local cache and let the first edit
          // create the scoped row. Never seed defaults into the database.
          applyServerConfig(result, false);
          set({
            themeConfigStatus: "server",
            themeConfigMessage: "No server theme config yet; local cache is in use.",
          });
        }
        return true;
      } catch (error) {
        set({
          themeConfigStatus: "error",
          themeConfigMessage:
            error instanceof Error ? error.message : "Theme service unavailable; using local cache.",
        });
        return false;
      }
    },
    setThemeScope: async (selector) => {
      if (!THEME_CONFIG_SCOPES.includes(selector.scope)) return false;
      if (get().dirty && !get().serverReady) {
        set({ themeConfigMessage: "The current theme has unsaved changes; save it first." });
        return false;
      }
      const previous = get();
      if (previous.dirty && previous.serverReady) {
        await enqueueScopedSave(previous.themeScope, previous.config, previous.scopeBaseline);
      }
      writeScopePreference(selector);
      set({ themeScope: selector, themeConfigStatus: "loading", themeConfigMessage: null });
      if (!canManageThemeProfiles() || !get().serverReady) {
        set({ scopeBaseline: configFromServer(undefined), themeConfigStatus: "local" });
        return true;
      }
      try {
        applyServerConfig(await fetchThemeConfig(selector), true);
        return true;
      } catch (error) {
        set({
          themeConfigStatus: "error",
          themeConfigMessage:
            error instanceof Error ? error.message : "Could not load the selected theme scope.",
        });
        return false;
      }
    },
    saveThemeScope: (expectedVersion) => {
      const state = get();
      if (!state.serverReady) {
        set({ themeConfigMessage: "Theme service unavailable; the local cache was updated." });
        return Promise.resolve(false);
      }
      return enqueueScopedSave(state.themeScope, state.config, state.scopeBaseline, expectedVersion);
    },
    resetThemeScope: async () => {
      if (!canManageThemeProfiles()) {
        set({ themeConfigStatus: "local", themeConfigMessage: "Theme config needs settings.manage." });
        return false;
      }
      const selector = get().themeScope;
      set({ themeConfigStatus: "saving", themeConfigMessage: null });
      try {
        await resetThemeConfig(selector);
        applyServerConfig(await fetchThemeConfig(selector), true);
        set({ themeConfigMessage: `Reset ${selector.scope} theme config.` });
        return true;
      } catch (error) {
        set({
          themeConfigStatus: "error",
          themeConfigMessage: error instanceof Error ? error.message : "Could not reset theme config.",
        });
        return false;
      }
    },
    reloadThemeScope: () => get().hydrateFromServer(true),
    loadSharedProfile: async () => {
      if (!canManageThemeProfiles()) {
        set({ profileStatus: "local", profileMessage: "Theme profiles need settings.manage." });
        return false;
      }
      set({ profileStatus: "loading", profileMessage: null });
      try {
        const record = await fetchThemeProfile();
        if (!record) {
          set({
            profileStatus: "local",
            profileMessage: "No shared profile yet. Local settings are in use.",
          });
          return false;
        }
        const raw =
          typeof record.payload === "string"
            ? (JSON.parse(record.payload) as unknown)
            : record.payload;
        if (!isStrictRecord(raw) || raw.schema !== THEME_PROFILE_SCHEMA) {
          throw new Error("Unsupported theme profile schema");
        }
        if (raw.version !== THEME_PROFILE_VERSION) throw new Error("Unsupported theme profile version");
        const bundle = validateThemeBundle(raw);
        if (!bundle) throw new Error("Shared theme profile failed validation");

        commitWithAppearance(bundle.config, false);
        commitLibrary(bundle.library);
        const meta = { id: record.id, updatedAt: record.updatedAt ?? null };
        writeProfileMeta(meta);
        set({
          profileStatus: "server",
          profileMessage: `Loaded shared profile${record.updatedAt ? ` from ${record.updatedAt}` : ""}.`,
          profileId: meta.id,
          profileUpdatedAt: meta.updatedAt,
        });
        return true;
      } catch (error) {
        set({
          profileStatus: "error",
          profileMessage: error instanceof Error ? error.message : "Could not load the shared theme profile.",
        });
        return false;
      }
    },
    saveSharedProfile: async () => {
      if (!canManageThemeProfiles()) {
        set({ profileStatus: "local", profileMessage: "Theme profiles need settings.manage." });
        return false;
      }
      set({ profileStatus: "saving", profileMessage: null });
      try {
        const state = get();
        const record = await saveThemeProfile({
          id: state.profileId,
          name: state.config.themeName,
          payload: {
            schema: THEME_PROFILE_SCHEMA,
            version: THEME_PROFILE_VERSION,
            config: cloneConfig(state.config),
            library: cloneLibrary(state.library),
          },
        });
        const meta = { id: record.id, updatedAt: record.updatedAt ?? null };
        writeProfileMeta(meta);
        set({
          profileStatus: "server",
          profileMessage: `Saved shared profile as ${THEME_PROFILE_CODE}.`,
          profileId: meta.id,
          profileUpdatedAt: meta.updatedAt,
        });
        return true;
      } catch (error) {
        set({
          profileStatus: "error",
          profileMessage: error instanceof Error ? error.message : "Could not save the shared theme profile.",
        });
        return false;
      }
    },
    beginPreview: (config, library) =>
      set({
        previewConfig: sanitizeThemeBuilderConfig(config),
        previewLibrary: library ? sanitizeLibrary(library) : null,
      }),
    endPreview: () => set({ previewConfig: null, previewLibrary: null }),
    update: (updater) => commit(updater(get().config)),
    reset: () => {
      // Reset is a deliberate full customization reset, including the mode
      // preference, and always goes through the shared authority.
      useThemeStore
        .getState()
        .setTheme(normalizeThemeAppearance(DEFAULT_THEME_BUILDER_CONFIG.appearance));
      const next = cloneConfig(DEFAULT_THEME_BUILDER_CONFIG);
      writeConfig(next);
      const state = get();
      set({
        config: next,
        previewConfig: null,
        previewLibrary: null,
        dirty: false,
        past: [...state.past, state.config].slice(-HISTORY_LIMIT),
        future: [],
        editRevision: state.editRevision + 1,
      });
      if (state.autoSave) {
        void enqueueScopedSave(state.themeScope, next, state.scopeBaseline);
      }
    },
    resetField: (path) => {
      const fallback = getThemeBuilderValue(DEFAULT_THEME_BUILDER_CONFIG, path);
      if (fallback === undefined) return;
      commit(setThemeBuilderValue(get().config, path, fallback));
    },
    setComponentProperty: (componentId, propertyKey, mode, value) => {
      const current = get().config;
      const next = cloneConfig(current);
      const modes = (next.components[componentId] ??= { light: {}, dark: {} });
      modes[mode][propertyKey] = value;
      // Tabs alignment has a preview attribute (data-align) and a separate
      // production override (data-tabs-alignment). Mirror the designer edit so
      // one control changes both, instead of only the preview.
      if (componentId === "tabs" && propertyKey === "alignment") {
        modes[mode].alignmentOverride = value;
      }
      commit(next);
    },
    resetComponentProperty: (componentId, propertyKey, mode = "both") => {
      const current = get().config;
      if (!current.components[componentId]) return;
      const next = cloneConfig(current);
      const modes = next.components[componentId];
      if (!modes) return;
      (mode === "both" ? (["light", "dark"] as StudioMode[]) : [mode]).forEach((entry) => {
        delete modes[entry][propertyKey];
        if (componentId === "tabs" && propertyKey === "alignment") {
          delete modes[entry].alignmentOverride;
        }
      });
      if (Object.keys(modes.light).length === 0 && Object.keys(modes.dark).length === 0) {
        delete next.components[componentId];
      }
      commit(next);
    },
    resetComponent: (componentId, mode = "both") => {
      const current = get().config;
      const modes = current.components[componentId];
      if (!modes) return;
      const next = cloneConfig(current);
      if (mode === "both") {
        delete next.components[componentId];
      } else {
        const nextModes = next.components[componentId];
        if (!nextModes) return;
        nextModes[mode] = {};
        if (Object.keys(nextModes.light).length === 0 && Object.keys(nextModes.dark).length === 0) {
          delete next.components[componentId];
        }
      }
      commit(next);
    },
    copyComponentMode: (componentId, from, to) => {
      const current = get().config;
      const next = cloneConfig(current);
      const modes = (next.components[componentId] ??= { light: {}, dark: {} });
      modes[to] = { ...modes[from] };
      commit(next);
    },
    applyPreset: (presetId) => {
      commitWithAppearance(createPresetConfig(presetId, cloneConfig(DEFAULT_THEME_BUILDER_CONFIG)));
    },
    setDefaultTheme: (id) => {
      const library = get().library;
      if (id && !library.themes.some((theme) => theme.id === id) && !BUILT_IN_PRESET_ID_SET.has(id)) {
        return;
      }
      commitLibrary({ ...library, defaultThemeId: id });
    },
    undo: () => {
      const state = get();
      if (state.past.length === 0) return;
      const previous = { ...state.past[state.past.length - 1], appearance: authorityMode() };
      if (state.autoSave) writeConfig(previous);
      set({
        config: previous,
        past: state.past.slice(0, -1),
        future: [state.config, ...state.future].slice(0, HISTORY_LIMIT),
        dirty: !state.autoSave,
        editRevision: state.editRevision + 1,
      });
      if (state.autoSave) {
        void enqueueScopedSave(state.themeScope, previous, state.scopeBaseline);
      }
    },
    redo: () => {
      const state = get();
      if (state.future.length === 0) return;
      const next = { ...state.future[0], appearance: authorityMode() };
      if (state.autoSave) writeConfig(next);
      set({
        config: next,
        past: [...state.past, state.config].slice(-HISTORY_LIMIT),
        future: state.future.slice(1),
        dirty: !state.autoSave,
        editRevision: state.editRevision + 1,
      });
      if (state.autoSave) {
        void enqueueScopedSave(state.themeScope, next, state.scopeBaseline);
      }
    },
    setAutoSave: (value) => {
      const state = get();
      set({ autoSave: value, dirty: value ? false : state.dirty });
      if (value) {
        writeConfig(state.config);
        void enqueueScopedSave(state.themeScope, state.config, state.scopeBaseline);
      }
    },
    persist: () => {
      const state = get();
      writeConfig(state.config);
      void enqueueScopedSave(state.themeScope, state.config, state.scopeBaseline);
      set({ dirty: false });
    },
    setAppearance: (appearance) => {
      // `auto` is a legacy alias; the shared authority only owns three modes.
      const preference = normalizeThemeAppearance(appearance);
      useThemeStore.getState().setTheme(preference);
      commit({ ...get().config, appearance: preference });
    },
    applyRadiusScale: (scale) => {
      const current = get().config;
      if (scale === "custom") {
        commit({ ...current, designTokens: { ...current.designTokens, radiusScale: scale } });
        return;
      }
      const radius = RADIUS_SCALE_VALUES[scale];
      commit({
        ...current,
        cardRadius: radius,
        buttonRadius: radius,
        inputs: { ...current.inputs, radius, selectRadius: radius },
        tables: { ...current.tables, radius, paginationRadius: radius },
        overlays: {
          ...current.overlays,
          modalRadius: radius,
          popupRadius: radius,
          tooltipRadius: radius,
        },
        badges: { ...current.badges, radius },
        icons: { ...current.icons, radius },
        header: { ...current.header, searchRadius: radius },
        designTokens: { ...current.designTokens, radiusScale: scale },
      });
    },
    setColor: (mode, key, value) => {
      const current = get().config;
      const raw = colorValue(value, current.colors[mode][key]);
      const next: ThemeColors = { ...current.colors[mode], [key]: raw };
      const colors = current.accessibility.autoContrast && BACKGROUND_COLOR_KEYS.has(key)
        ? (autoFixThemeContrast(next, current.accessibility.target, "text").colors as ThemeColors)
        : next;
      commit({ ...current, colors: { ...current.colors, [mode]: colors } });
    },
    fixContrast: (scope = "all", mode) => {
      const current = get().config;
      const colors = { ...current.colors };
      const modes: ThemeMode[] = mode ? [mode] : ["light", "dark"];
      modes.forEach((entry) => {
        colors[entry] = autoFixThemeContrast(
          colors[entry],
          current.accessibility.target,
          scope
        ).colors as ThemeColors;
      });
      commit({ ...current, colors });
    },
    saveTheme: (name) => {
      const trimmed = name.trim();
      if (!trimmed) return null;
      const id = createThemeId("saved");
      const library = get().library;
      const theme: SavedTheme = {
        id,
        name: trimmed.slice(0, 80),
        config: cloneConfig(get().config),
        createdAt: Date.now(),
        favorite: false,
      };
      commitLibrary({
        ...library,
        themes: [theme, ...library.themes].slice(0, 30),
        recentIds: [id, ...library.recentIds.filter((entry) => entry !== id)].slice(0, 8),
      });
      return id;
    },
    applySavedTheme: (id) => {
      const theme = get().library.themes.find((item) => item.id === id);
      if (!theme) return;
      const library = get().library;
      commitWithAppearance(cloneConfig(theme.config));
      commitLibrary({
        ...library,
        recentIds: [id, ...library.recentIds.filter((entry) => entry !== id)].slice(0, 8),
      });
    },
    duplicateTheme: (id) => {
      const library = get().library;
      const theme = library.themes.find((item) => item.id === id);
      if (!theme) return;
      const duplicateId = createThemeId("copy");
      const duplicate: SavedTheme = {
        ...theme,
        id: duplicateId,
        name: `${theme.name} copy`.slice(0, 80),
        config: cloneConfig(theme.config),
        createdAt: Date.now(),
        favorite: false,
      };
      commitLibrary({ ...library, themes: [duplicate, ...library.themes].slice(0, 30) });
    },
    renameTheme: (id, name) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const library = get().library;
      commitLibrary({
        ...library,
        themes: library.themes.map((theme) =>
          theme.id === id ? { ...theme, name: trimmed.slice(0, 80) } : theme
        ),
      });
    },
    deleteTheme: (id) => {
      const library = get().library;
      commitLibrary({
        ...library,
        themes: library.themes.filter((theme) => theme.id !== id),
        recentIds: library.recentIds.filter((entry) => entry !== id),
      });
    },
    toggleFavorite: (id) => {
      const library = get().library;
      commitLibrary({
        ...library,
        themes: library.themes.map((theme) =>
          theme.id === id ? { ...theme, favorite: !theme.favorite } : theme
        ),
      });
    },
    importConfig: (json) => {
      try {
        const parsed = JSON.parse(json) as unknown;
        // Validation completes before any mutation: a malformed bundle must
        // leave config, preview, library and persisted state untouched.
        const bundle = validateThemeBundle(parsed);
        if (!bundle) return false;
        commitWithAppearance(bundle.config, false);
        commitLibrary(bundle.library);
        return true;
      } catch {
        return false;
      }
    },
    exportConfig: () => JSON.stringify(createThemeBundle(get().config, get().library), null, 2),
  };
});
