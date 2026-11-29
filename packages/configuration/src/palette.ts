import { SKYVIEW_TOKENS, SKYVIEW_THEMES } from "./tokens";

const c = SKYVIEW_TOKENS.color;
const light = SKYVIEW_THEMES.light;
const dark = SKYVIEW_THEMES.dark;

export const DESIGN_TOKENS = {
  color: {
    background: "--background",
    foreground: "--foreground",
    card: "--card",
    cardForeground: "--card-foreground",
    primary: "--primary",
    primaryForeground: "--primary-foreground",
    secondary: "--secondary",
    muted: "--muted",
    mutedForeground: "--muted-foreground",
    subtle: "--subtle",
    accent: "--accent",
    destructive: "--destructive",
    border: "--border",
    input: "--input",
    ring: "--ring",
    success: "--success",
    warning: "--warning",
    info: "--info"
  },
  radius: {
    xs: "--radius-xs",
    sm: "--radius-sm",
    md: "--radius-md",
    lg: "--radius-lg",
    xl: "--radius-xl"
  },
  fontSize: {
    micro: "--font-size-micro",
    caption: "--font-size-caption",
    metric: "--font-size-metric"
  },
  control: {
    height: "--theme-control-height",
    minHitArea: "--theme-control-min-hit-area"
  },
  tracking: {
    label: "--tracking-label",
    labelWide: "--tracking-label-wide",
    code: "--tracking-code"
  },
  shadow: {
    sm: "--shadow-sm",
    md: "--shadow-md",
    lg: "--shadow-lg"
  },
  spacing: {
    page: "--space-page",
    panel: "--space-panel",
    card: "--space-card"
  },
  border: {
    strong: "--border-width-strong"
  },
  layout: {
    contentMaxWidth: "--layout-content-max-width",
    contentWideMaxWidth: "--layout-content-wide-max-width",
    sidebarMobileWidth: "--layout-sidebar-mobile-width",
    sidebarMobileViewportMax: "--layout-sidebar-mobile-viewport-max",
    menuTileMinWidth: "--layout-menu-tile-min-width",
    tableDetailMinWidth: "--layout-table-detail-min-width",
    posCartWidthSm: "--layout-pos-cart-width-sm",
    posCartWidthMd: "--layout-pos-cart-width-md",
    posCartWidthLg: "--layout-pos-cart-width-lg",
    posMenuRailWidthMd: "--layout-pos-menu-rail-width-md",
    posMenuRailWidthLg: "--layout-pos-menu-rail-width-lg",
    posBadgeMinWidthSm: "--layout-pos-badge-min-width-sm",
    posBadgeMinWidthLg: "--layout-pos-badge-min-width-lg",
    toastMaxWidth: "--layout-toast-max-width",
    toastCompactMaxWidth: "--layout-toast-compact-max-width",
    toastViewportWidth: "--layout-toast-viewport-width",
    modalMaxHeightLg: "--layout-modal-max-height-lg",
    modalMaxHeightXl: "--layout-modal-max-height-xl",
    adminDetailWidth: "--layout-admin-detail-width",
    filterActionsWidth: "--layout-filter-actions-width",
    tableSearchMinWidth: "--layout-table-search-min-width",
    tableDetailMediumWidth: "--layout-table-detail-medium-width",
    tableDetailWideWidth: "--layout-table-detail-wide-width",
    workspaceBuilderMaxWidth: "--layout-workspace-builder-max-width",
    workspaceDesignerMaxWidth: "--layout-workspace-designer-max-width",
    authMaxWidth: "--layout-auth-max-width",
    authFormMaxWidth: "--layout-auth-form-max-width",
    navResultsMaxHeight: "--layout-nav-results-max-height",
    searchResultsMaxHeight: "--layout-search-results-max-height",
    studioCategoriesWidth: "--layout-studio-categories-width",
    studioSettingsWidth: "--layout-studio-settings-width",
    sidebarExpandedOffset: "--layout-sidebar-expanded-offset",
    sheetWidth: "--layout-sheet-width"
  },
  zIndex: {
    stickyHeader: "--z-sticky-header",
    sheet: "--z-sheet",
    toast: "--z-toast",
    tooltip: "--z-tooltip",
    dialog: "--z-dialog",
    dialogForeground: "--z-dialog-foreground",
    dropdown: "--z-dropdown"
  },
  font: {
    sans: "--font-sans",
    tamil: "--font-tamil"
  }
} as const;

/** Concrete values behind DESIGN_TOKENS; every value comes from tokens.ts. */
export const RESTAURANT_PALETTE = {
  light: {
    background: light.background,
    foreground: light.foreground,
    card: light.card,
    cardForeground: light.foreground,
    primary: light.primary,
    primaryForeground: light.onPrimary,
    secondary: light.surface,
    muted: light.surface,
    mutedForeground: light.muted,
    subtle: light.subtle,
    accent: light.primarySubtle,
    destructive: light.danger,
    border: light.border,
    divider: c.neutral[100],
    header: light.card,
    navigation: light.card,
    backdrop: c.neutral[950],
    sidebar: light.card,
    sidebarForeground: light.foreground,
    sidebarMuted: light.muted,
    sidebarActive: light.primarySubtle,
    sidebarBorder: c.neutral[300],
    sidebarIcon: light.muted,
    sidebarIndicator: light.primary,
    input: light.border,
    ring: light.primary,
    success: light.success,
    warning: light.warning,
    info: light.info,
    gold: light.warning,
    sand: c.neutral[100],
    terracotta: light.danger
  },
  dark: {
    background: dark.background,
    foreground: dark.foreground,
    card: dark.card,
    cardForeground: dark.foreground,
    primary: dark.primary,
    primaryForeground: dark.onPrimary,
    secondary: dark.surface,
    muted: dark.surface,
    mutedForeground: dark.muted,
    subtle: dark.subtle,
    accent: dark.primarySubtle,
    destructive: dark.danger,
    border: dark.border,
    divider: dark.surface,
    header: dark.card,
    navigation: dark.card,
    backdrop: c.neutral[950],
    sidebar: dark.card,
    sidebarForeground: dark.foreground,
    sidebarMuted: dark.muted,
    sidebarActive: dark.primarySubtle,
    sidebarBorder: c.neutral[700],
    sidebarIcon: dark.muted,
    sidebarIndicator: dark.primary,
    input: c.neutral[700],
    ring: dark.primary,
    success: dark.success,
    warning: dark.warning,
    info: dark.info,
    gold: dark.warning,
    sand: dark.surface,
    terracotta: dark.danger
  },
  brand: {
    charcoal: c.neutral[950],
    forest: c.teal[900],
    forestDeep: c.teal[950],
    ivory: "#ffffff",
    black: c.neutral[950],
    sand: c.neutral[100],
    terracotta: c.danger.light,
    gold: c.warning.light
  }
} as const;
