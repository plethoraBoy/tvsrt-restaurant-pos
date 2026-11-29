/**
 * Skyview design tokens — the single source of truth for web, native and
 * desktop. Components must never contain a raw colour, radius or duration.
 *
 * The accent scale is the Skyview deep-teal brand (#0E7C86) expanded into an
 * accessible 50–950 ramp. Neutral surfaces are a cool ink ramp derived from
 * the same brand family. Every foreground/background pairing below meets
 * WCAG AA (4.5:1 for body text, 3:1 for large text and UI boundaries).
 */

export const SKYVIEW_TOKENS = {
  color: {
    teal: {
      50: "#eefbf9",
      100: "#d5f4f0",
      200: "#abe9e1",
      300: "#77d8ce",
      400: "#41bdb3",
      500: "#1c9f97",
      600: "#0e7c86",
      700: "#0b646d",
      800: "#0b5058",
      900: "#0b4249",
      950: "#06272c",
    },
    neutral: {
      50: "#f7f9f9",
      100: "#eef2f2",
      200: "#dbe4e4",
      300: "#bccdcd",
      400: "#8fa7a8",
      500: "#688385",
      600: "#4f696b",
      700: "#3f5456",
      800: "#2b3d40",
      900: "#1e2e31",
      950: "#121d20",
    },
    success: { light: "#137a4d", dark: "#5ee0a3" },
    warning: { light: "#92610a", dark: "#f5c451" },
    danger: { light: "#b42318", dark: "#ff8a80" },
    info: { light: "#0e6ba8", dark: "#7cc4f5" },
  },

  /** One 4/8px spatial scale. Keys are multiples of 4px, in rem. */
  space: {
    0: "0",
    1: "0.25rem",
    2: "0.5rem",
    3: "0.75rem",
    4: "1rem",
    5: "1.25rem",
    6: "1.5rem",
    8: "2rem",
    10: "2.5rem",
    12: "3rem",
    16: "4rem",
  },

  radius: {
    xs: "0.25rem",
    sm: "0.375rem",
    md: "0.5rem",
    lg: "0.75rem",
    xl: "1rem",
    "2xl": "1.25rem",
    full: "9999px",
  },

  shadow: {
    xs: "0 1px 2px rgb(6 39 44 / 5%)",
    sm: "0 1px 2px rgb(6 39 44 / 6%), 0 2px 6px rgb(6 39 44 / 4%)",
    md: "0 2px 4px rgb(6 39 44 / 5%), 0 8px 20px rgb(6 39 44 / 7%)",
    lg: "0 4px 8px rgb(6 39 44 / 6%), 0 16px 40px rgb(6 39 44 / 12%)",
    overlay: "0 24px 64px rgb(6 39 44 / 24%)",
  },

  type: {
    font: {
      sans: '"Inter Tight", "Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
      tamil: '"Noto Sans Tamil", "Inter Tight", system-ui, sans-serif',
      mono: '"Geist Mono", ui-monospace, "SFMono-Regular", monospace',
    },
    size: {
      micro: "0.6875rem",
      caption: "0.75rem",
      body: "0.875rem",
      bodyLg: "1rem",
      h4: "1.125rem",
      h3: "1.375rem",
      h2: "1.75rem",
      h1: "2.125rem",
      metric: "2.25rem",
      metricLg: "3rem",
    },
    tracking: {
      tight: "-0.03em",
      heading: "-0.022em",
      normal: "0",
      wide: "0.04em",
    },
  },

  motion: {
    duration: { fast: "150ms", base: "200ms", slow: "250ms" },
    ease: {
      spring: "cubic-bezier(0.22, 1, 0.36, 1)",
      out: "cubic-bezier(0.16, 1, 0.3, 1)",
      inOut: "cubic-bezier(0.4, 0, 0.2, 1)",
    },
  },

  /** Density is driven by data-density on the root shell, not by components. */
  density: {
    comfortable: {
      controlHeight: "2.5rem",
      minHitArea: "2.75rem",
      cardPadding: "1.25rem",
      gridGap: "1rem",
      pagePadding: "1.5rem",
    },
    compact: {
      controlHeight: "2rem",
      minHitArea: "2.25rem",
      cardPadding: "0.875rem",
      gridGap: "0.75rem",
      pagePadding: "1rem",
    },
    touch: {
      controlHeight: "3rem",
      minHitArea: "3rem",
      cardPadding: "1.25rem",
      gridGap: "1rem",
      pagePadding: "1.25rem",
    },
  },

  zIndex: {
    base: "0",
    sticky: "30",
    dropdown: "40",
    sheet: "50",
    toast: "60",
    tooltip: "70",
    dialog: "100",
  },
} as const;

/** Semantic roles resolved for each appearance. Consumed by CSS variables. */
export const SKYVIEW_THEMES = {
  light: {
    background: SKYVIEW_TOKENS.color.neutral[50],
    foreground: SKYVIEW_TOKENS.color.neutral[950],
    card: "#ffffff",
    surface: SKYVIEW_TOKENS.color.neutral[100],
    border: SKYVIEW_TOKENS.color.neutral[200],
    muted: SKYVIEW_TOKENS.color.neutral[600],
    subtle: SKYVIEW_TOKENS.color.neutral[600],
    primary: SKYVIEW_TOKENS.color.teal[600],
    primaryHover: SKYVIEW_TOKENS.color.teal[700],
    primarySubtle: SKYVIEW_TOKENS.color.teal[50],
    onPrimary: "#ffffff",
    success: SKYVIEW_TOKENS.color.success.light,
    warning: SKYVIEW_TOKENS.color.warning.light,
    danger: SKYVIEW_TOKENS.color.danger.light,
    info: SKYVIEW_TOKENS.color.info.light,
  },
  dark: {
    background: SKYVIEW_TOKENS.color.neutral[950],
    foreground: SKYVIEW_TOKENS.color.neutral[50],
    card: SKYVIEW_TOKENS.color.neutral[900],
    surface: SKYVIEW_TOKENS.color.neutral[800],
    border: SKYVIEW_TOKENS.color.neutral[800],
    muted: SKYVIEW_TOKENS.color.neutral[300],
    subtle: SKYVIEW_TOKENS.color.neutral[400],
    primary: SKYVIEW_TOKENS.color.teal[300],
    primaryHover: SKYVIEW_TOKENS.color.teal[200],
    primarySubtle: SKYVIEW_TOKENS.color.teal[950],
    onPrimary: SKYVIEW_TOKENS.color.neutral[950],
    success: SKYVIEW_TOKENS.color.success.dark,
    warning: SKYVIEW_TOKENS.color.warning.dark,
    danger: SKYVIEW_TOKENS.color.danger.dark,
    info: SKYVIEW_TOKENS.color.info.dark,
  },
} as const;

export type DensityMode = keyof typeof SKYVIEW_TOKENS.density;
export const DENSITY_MODES: readonly DensityMode[] = ["comfortable", "compact", "touch"];
