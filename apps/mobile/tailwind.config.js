// NativeWind 4.2.7 / Tailwind CSS v3 design-system configuration.
// Follows the stable v4 Expo setup: nativewind/preset + global.css + Babel
// preset + withNativeWind(config, { input }). Dynamic light/dark values are
// supplied at runtime by `vars()` (see src/theme/vars.ts); every colour below
// resolves through a CSS variable with a concrete light fallback.
/** @type {import('tailwindcss').Config} */

// Optional native container queries. The plugin is not a NativeWind peer dep,
// so the config stays loadable when it is absent; breakpoint-based responsive
// utilities work in either case.
let containerQueries = null;
try {
  containerQueries = require("@tailwindcss/container-queries");
} catch {
  containerQueries = null;
}

/** @type {(helpers: { addBase: (styles: Record<string, unknown>) => void }) => void} */
const cssVariables = ({ addBase }) => {
  addBase({
    ":root": {
      "--background": "#f4f6fa",
      "--foreground": "#0f172a",
      "--surface": "#ffffff",
      "--surface-raised": "#ffffff",
      "--card": "#ffffff",
      "--card-foreground": "#0f172a",
      "--primary": "#0e7c86",
      "--primary-foreground": "#ffffff",
      "--primary-hover": "#0b626b",
      "--primary-light": "#e6f4f5",
      "--secondary": "#eef2f7",
      "--muted": "#eef2f7",
      "--muted-foreground": "#64748b",
      "--border": "#e2e8f0",
      "--input": "#e2e8f0",
      "--ring": "#0e7c86",
      "--success": "#15803d",
      "--warning": "#b45309",
      "--danger": "#b91c1c",
      "--destructive": "#b91c1c",
      "--info": "#1d4ed8",
      "--radius-sm": "8px",
      "--radius-md": "12px",
      "--radius-lg": "16px",
      "--radius-xl": "20px",
      "--shadow-sm": "0 1px 2px rgba(2, 6, 23, 0.08)",
      "--shadow-md": "0 4px 12px rgba(2, 6, 23, 0.16)",
      "--shadow-lg": "0 12px 32px rgba(2, 6, 23, 0.24)",
    },
    ".dark": {
      "--background": "#0a1018",
      "--foreground": "#f8fafc",
      "--surface": "#111b29",
      "--surface-raised": "#17243a",
      "--card": "#111b29",
      "--card-foreground": "#f8fafc",
      "--primary": "#5eead4",
      "--primary-foreground": "#042f2e",
      "--primary-hover": "#99f6e4",
      "--primary-light": "#123b3a",
      "--secondary": "#17243a",
      "--muted": "#17243a",
      "--muted-foreground": "#94a3b8",
      "--border": "#25344a",
      "--input": "#25344a",
      "--ring": "#5eead4",
      "--success": "#4ade80",
      "--warning": "#fbbf24",
      "--danger": "#f87171",
      "--destructive": "#f87171",
      "--info": "#60a5fa",
    },
  });
};

module.exports = {
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
  darkMode: "class",
  presets: [
    require("nativewind/preset"),
    // Short build paths copy apps/mobile without workspace symlinks; resolve
    // the shared preset by relative path (same fix as the earlier APK build).
    require("../../packages/configuration/src/tailwind-preset.ts"),
  ],
  theme: {
    extend: {
      screens: {
        // Phone is the default; tablet/desktop use NativeWind media queries.
        sm: "640px",
        md: "768px",
        tablet: "768px",
        lg: "1024px",
        xl: "1280px",
      },
      colors: {
        // Night Service semantic vocabulary — values come from runtime vars().
        background: "var(--background, #f4f6fa)",
        foreground: "var(--foreground, #0f172a)",
        surface: "var(--surface, #ffffff)",
        "surface-raised": "var(--surface-raised, #ffffff)",
        primary: "var(--primary, #0e7c86)",
        "primary-foreground": "var(--primary-foreground, #ffffff)",
        "primary-hover": "var(--primary-hover, #0b626b)",
        "primary-light": "var(--primary-light, #e6f4f5)",
        border: "var(--border, #e2e8f0)",
        muted: "var(--muted, #eef2f7)",
        "muted-foreground": "var(--muted-foreground, #64748b)",
        success: "var(--success, #15803d)",
        warning: "var(--warning, #b45309)",
        danger: "var(--danger, #b91c1c)",
        destructive: "var(--destructive, #b91c1c)",
        info: "var(--info, #1d4ed8)",
        input: "var(--input, #e2e8f0)",
        ring: "var(--ring, #0e7c86)",
        card: "var(--card, #ffffff)",
        "card-foreground": "var(--card-foreground, #0f172a)",
        // Legacy aliases still used by existing screens.
        charcoal: "#111827",
        forest: "#1e293b",
        "forest-deep": "#111827",
        ivory: "#ffffff",
        gold: "#d97706",
        sand: "#f1f5f9",
        terracotta: "#dc2626",
      },
      // 8pt spacing scale (4px half-steps for optical alignment).
      spacing: {
        1: "4px",
        2: "8px",
        3: "12px",
        4: "16px",
        5: "20px",
        6: "24px",
        8: "32px",
        10: "40px",
        12: "48px",
        16: "64px",
        page: "16px",
        "page-sm": "12px",
        panel: "16px",
        card: "16px",
        field: "12px",
        section: "20px",
      },
      fontSize: {
        // Semantic aliases used across native screens.
        xs: ["12px", { lineHeight: "16px" }],
        sm: ["13px", { lineHeight: "18px" }],
        lg: ["16px", { lineHeight: "22px" }],
        xl: ["18px", { lineHeight: "24px" }],
        "2xl": ["20px", { lineHeight: "26px" }],
        micro: ["11px", { lineHeight: "16px" }],
        caption: ["12px", { lineHeight: "16px" }],
        label: ["13px", { lineHeight: "18px" }],
        body: ["14px", { lineHeight: "20px" }],
        base: ["14px", { lineHeight: "20px" }],
        "card-title": ["16px", { lineHeight: "22px" }],
        cardTitle: ["16px", { lineHeight: "22px" }],
        title: ["18px", { lineHeight: "24px" }],
        "section-title": ["20px", { lineHeight: "26px" }],
        section: ["20px", { lineHeight: "26px" }],
        "page-title": ["22px", { lineHeight: "28px" }],
        display: ["30px", { lineHeight: "36px" }],
        // Prices always use `tabular-nums` in components (see type scale).
        price: ["22px", { lineHeight: "28px" }],
        "price-lg": ["34px", { lineHeight: "40px" }],
        priceLg: ["34px", { lineHeight: "40px" }],
        total: ["16px", { lineHeight: "22px" }],
      },
      borderRadius: {
        xs: "4px",
        sm: "8px",
        md: "12px",
        lg: "16px",
        xl: "20px",
        "2xl": "20px",
      },
      borderWidth: {
        strong: "1.5px",
      },
      boxShadow: {
        sm: "0 1px 2px rgba(2, 6, 23, 0.08)",
        md: "0 4px 12px rgba(2, 6, 23, 0.16)",
        lg: "0 12px 32px rgba(2, 6, 23, 0.24)",
      },
      minHeight: {
        touch: "48px",
        hit: "48px",
        primary: "52px",
      },
      minWidth: {
        touch: "48px",
        hit: "48px",
      },
      opacity: {
        disabled: "0.5",
      },
      transitionDuration: {
        press: "90ms",
        release: "160ms",
        screen: "180ms",
        sheet: "260ms",
      },
    },
  },
  plugins: [
    ...(containerQueries ? [containerQueries] : []),
    cssVariables,
  ],
};
