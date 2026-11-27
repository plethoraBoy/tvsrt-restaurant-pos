import type { ThemeBuilderConfig } from "@/store/themeBuilderStore";

export type BuiltInPresetId =
  | "balanced"
  | "professional-blue"
  | "modern-minimal"
  | "dark-enterprise"
  | "soft-neutral"
  | "high-contrast"
  | "custom-theme";

export interface ThemePresetDefinition {
  id: BuiltInPresetId;
  name: string;
  description: string;
  create: (base: ThemeBuilderConfig) => ThemeBuilderConfig;
}

const withThemeName = (config: ThemeBuilderConfig, name: string): ThemeBuilderConfig => ({
  ...config,
  themeName: name,
});

/**
 * Built-in starting points. Every preset is derived from the current defaults
 * so future default-token changes stay in one place.
 */
export const THEME_PRESETS: ThemePresetDefinition[] = [
  {
    id: "balanced",
    name: "Balanced",
    description: "Neutral light theme with blue primary actions.",
    create: (base) => withThemeName(base, "Balanced"),
  },
  {
    id: "professional-blue",
    name: "Professional Blue",
    description: "Crisp blue surfaces and stronger primary emphasis.",
    create: (base) => ({
      ...withThemeName(base, "Professional Blue"),
      colors: {
        light: {
          ...base.colors.light,
          primary: "#1d4ed8",
          accent: "#dbeafe",
          selection: "#dbeafe",
          active: "#dbeafe",
          buttonPrimary: "#1d4ed8",
          buttonPrimaryHover: "#1e40af",
        },
        dark: {
          ...base.colors.dark,
          primary: "#60a5fa",
          accent: "#1e3a8a",
          buttonPrimary: "#60a5fa",
          buttonPrimaryHover: "#93c5fd",
        },
      },
    }),
  },
  {
    id: "modern-minimal",
    name: "Modern Minimal",
    description: "Restrained radius, no card shadows and quiet chrome.",
    create: (base) => ({
      ...withThemeName(base, "Modern Minimal"),
      cardRadius: 8,
      buttonRadius: 6,
      showShadows: false,
      cards: { ...base.cards, elevation: 0, hoverEffect: "border" },
      inputs: { ...base.inputs, radius: 6, selectRadius: 6 },
      tables: { ...base.tables, radius: 6, shadow: false },
      overlays: { ...base.overlays, modalRadius: 8, modalShadow: false, popupRadius: 6 },
    }),
  },
  {
    id: "dark-enterprise",
    name: "Dark Enterprise",
    description: "Dark application chrome with high-legibility surfaces.",
    create: (base) => ({
      ...withThemeName(base, "Dark Enterprise"),
      appearance: "dark",
      colors: {
        light: base.colors.light,
        dark: {
          ...base.colors.dark,
          primary: "#60a5fa",
          card: "#111827",
          surface: "#1e293b",
          foreground: "#f8fafc",
          muted: "#cbd5e1",
          border: "#475569",
        },
      },
    }),
  },
  {
    id: "soft-neutral",
    name: "Soft Neutral",
    description: "Warm neutral palette with softer contrast.",
    create: (base) => ({
      ...withThemeName(base, "Soft Neutral"),
      cardRadius: 16,
      buttonRadius: 12,
      colors: {
        light: {
          ...base.colors.light,
          background: "#faf9f7",
          surface: "#f5f4f1",
          primary: "#475569",
          accent: "#f1f5f9",
          border: "#ddd9d2",
          buttonPrimary: "#475569",
          buttonPrimaryHover: "#334155",
        },
        dark: {
          ...base.colors.dark,
          card: "#1c1917",
          surface: "#292524",
          primary: "#cbd5e1",
          border: "#44403c",
        },
      },
    }),
  },
  {
    id: "high-contrast",
    name: "High Contrast",
    description: "Maximum contrast for accessibility-focused deployments.",
    create: (base) => ({
      ...withThemeName(base, "High Contrast"),
      cardRadius: 4,
      buttonRadius: 4,
      showShadows: false,
      accessibility: { ...base.accessibility, autoContrast: true, target: "AAA" },
      colors: {
        light: {
          ...base.colors.light,
          background: "#ffffff",
          foreground: "#000000",
          card: "#ffffff",
          surface: "#ffffff",
          textSecondary: "#111111",
          muted: "#1f2937",
          border: "#000000",
          divider: "#111111",
          primary: "#000000",
          buttonPrimary: "#000000",
          buttonPrimaryText: "#ffffff",
          buttonPrimaryHover: "#111827",
          inputBorder: "#000000",
          tableHeader: "#000000",
          tableHeaderText: "#ffffff",
          tableBorder: "#000000",
        },
        dark: {
          ...base.colors.dark,
          background: "#000000",
          foreground: "#ffffff",
          card: "#000000",
          surface: "#111111",
          textSecondary: "#ffffff",
          muted: "#e5e7eb",
          border: "#ffffff",
          divider: "#e5e7eb",
          primary: "#ffffff",
          buttonPrimary: "#ffffff",
          buttonPrimaryText: "#000000",
          buttonPrimaryHover: "#e5e7eb",
          inputBorder: "#ffffff",
          tableHeader: "#ffffff",
          tableHeaderText: "#000000",
          tableBorder: "#ffffff",
        },
      },
    }),
  },
  {
    id: "custom-theme",
    name: "Custom Theme",
    description: "Start from the current defaults and save your own preset.",
    create: (base) => withThemeName(base, "Custom Theme"),
  },
];

export const BUILT_IN_PRESET_IDS = THEME_PRESETS.map((preset) => preset.id);

export function createPresetConfig(
  presetId: BuiltInPresetId,
  base: ThemeBuilderConfig
): ThemeBuilderConfig {
  const preset = THEME_PRESETS.find((entry) => entry.id === presetId);
  return preset ? preset.create(base) : withThemeName(base, presetId);
}
