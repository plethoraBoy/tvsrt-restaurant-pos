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

// CSS variables live once in global.css. Tailwind only consumes var() names.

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
        // Service Deck semantic vocabulary — values come from runtime vars().
        background: "var(--background, #f4f2ed)",
        foreground: "var(--foreground, #12333b)",
        surface: "var(--surface, #ffffff)",
        "surface-raised": "var(--surface-raised, #ffffff)",
        primary: "var(--primary, #0e7c86)",
        "primary-foreground": "var(--primary-foreground, #ffffff)",
        "primary-hover": "var(--primary-hover, #0e7c86)",
        "primary-light": "var(--primary-light, #e8f1f0)",
        border: "var(--border, #d9ddd7)",
        muted: "var(--muted, #f4f2ed)",
        "muted-foreground": "var(--muted-foreground, #586b70)",
        success: "var(--success, #177245)",
        warning: "var(--warning, #a16207)",
        danger: "var(--danger, #b42318)",
        destructive: "var(--destructive, #b42318)",
        info: "var(--info, #0e7c86)",
        overlay: "var(--overlay, rgba(0, 0, 0, 0.6))",
        input: "var(--input, #d9ddd7)",
        ring: "var(--ring, #0e7c86)",
        card: "var(--card, #ffffff)",
        "card-foreground": "var(--card-foreground, #12333b)",
      },
      width: {
        "cart-panel": "var(--cart-panel-width, 34%)",
      },
      maxWidth: {
        content: "1100px",
        onboarding: "var(--onboarding-max-width, 720px)",
        "cart-panel": "var(--cart-panel-max-width, 440px)",
      },
      // 4px base unit; work surfaces use 8pt rhythm.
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
        eyebrow: ["10px", { lineHeight: "14px", letterSpacing: "0.14em" }],
        micro: ["11px", { lineHeight: "16px" }],
        data: ["12px", { lineHeight: "18px" }],
        xs: ["12px", { lineHeight: "18px" }],
        sm: ["13px", { lineHeight: "18px" }],
        lg: ["14px", { lineHeight: "18px" }],
        xl: ["16px", { lineHeight: "22px" }],
        "2xl": ["18px", { lineHeight: "24px" }],
        caption: ["12px", { lineHeight: "18px" }],
        label: ["13px", { lineHeight: "18px" }],
        body: ["13px", { lineHeight: "20px" }],
        base: ["13px", { lineHeight: "20px" }],
        "card-title": ["14px", { lineHeight: "18px" }],
        cardTitle: ["14px", { lineHeight: "18px" }],
        title: ["16px", { lineHeight: "22px" }],
        "section-title": ["18px", { lineHeight: "24px" }],
        section: ["18px", { lineHeight: "24px" }],
        "page-title": ["24px", { lineHeight: "30px" }],
        display: ["24px", { lineHeight: "30px" }],
        // Prices always use `tabular-nums` in components (see type scale).
        price: ["18px", { lineHeight: "24px" }],
        "price-lg": ["24px", { lineHeight: "30px" }],
        priceLg: ["24px", { lineHeight: "30px" }],
        total: ["14px", { lineHeight: "20px" }],
      },
      borderRadius: {
        control: "4px",
        panel: "6px",
        sheet: "8px",
        xs: "4px",
        sm: "4px",
        md: "6px",
        lg: "6px",
        xl: "8px",
        "2xl": "8px",
        full: "9999px",
      },
      borderWidth: {
        strong: "1.5px",
      },
      boxShadow: {
        none: "none",
        sm: "none",
        md: "0 6px 18px rgba(0, 0, 0, 0.24)",
        lg: "0 8px 24px rgba(0, 0, 0, 0.24)",
      },
      minHeight: {
        touch: "48px",
        hit: "48px",
        primary: "52px",
      },
      minWidth: {
        touch: "48px",
        hit: "48px",
        "cart-panel": "var(--cart-panel-min-width, 320px)",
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
  plugins: [...(containerQueries ? [containerQueries] : [])],
};
