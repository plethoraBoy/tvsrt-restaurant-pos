import { SKYVIEW_TOKENS } from "@restaurant-pos/configuration";

/**
 * Registry of shared, reusable components exposed by the Component Preview
 * Studio. Only components that exist in `@restaurant-pos/ui` belong here;
 * feature-only POS screens are listed separately as unavailable checklist
 * items by the Studio.
 */

export type StudioMode = "light" | "dark";

export type ComponentThemeValue = string | number | boolean;
export type ComponentThemeProperties = Record<string, ComponentThemeValue>;
export type ComponentThemeModeValues = Record<StudioMode, ComponentThemeProperties>;
export type ComponentOverrideMap = Partial<Record<ComponentId, ComponentThemeModeValues>>;

export type ComponentCategoryId =
  | "actions"
  | "forms"
  | "data"
  | "feedback"
  | "overlays"
  | "navigation";

export type ComponentPropertySection =
  | "appearance"
  | "colors"
  | "dimensions"
  | "spacing"
  | "typography"
  | "borders"
  | "shadows"
  | "interaction"
  | "responsive"
  | "advanced";

export type ComponentPropertyType = "color" | "number" | "boolean" | "select";

export interface ComponentPropertyOption {
  value: string;
  label: string;
}

export interface ComponentPropertyDefinition {
  key: string;
  label: string;
  section: ComponentPropertySection;
  type: ComponentPropertyType;
  defaultValue: ComponentThemeValue;
  darkFallback?: ComponentThemeValue;
  cssVar?: string;
  attribute?: string;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: ComponentPropertyOption[];
  toCss?: (value: ComponentThemeValue) => string;
  /** Registry/machine-only property: painted on the root but never shown as a Studio control. */
  internal?: boolean;
}

export interface ComponentDefinition {
  id: string;
  label: string;
  category: ComponentCategoryId;
  description: string;
  properties: ComponentPropertyDefinition[];
  states: string[];
}

const SHADOW_OPTIONS: ComponentPropertyOption[] = [
  { value: "none", label: "None" },
  { value: "sm", label: "Small" },
  { value: "md", label: "Medium" },
  { value: "lg", label: "Large" },
];

const ANIMATION_OPTIONS: ComponentPropertyOption[] = [
  { value: "none", label: "None" },
  { value: "fade", label: "Fade" },
  { value: "slide", label: "Slide" },
];

const SELECT_ALIGN_OPTIONS: ComponentPropertyOption[] = [
  { value: "start", label: "Start" },
  { value: "center", label: "Center" },
  { value: "end", label: "End" },
];

const shadowCss = (value: ComponentThemeValue): string =>
  value === "none" || value === "" ? "none" : `var(--shadow-${String(value)}-value)`;

const animationCss = (value: ComponentThemeValue): string => {
  if (value === "fade") return "studioFadeIn";
  if (value === "slide") return "studioSlideIn";
  return "none";
};

/**
 * Component variables that should keep following global application colours
 * until the user explicitly overrides them for that one component.
 */
const COMPONENT_VARIABLE_FALLBACKS: Record<string, string> = {
  // Dimension variables must stay chained to the global theme controls, never
  // become literal pixel values written on <html>.
  "--button-primary-radius": "var(--theme-button-radius, var(--radius-md))",
  "--button-height": "var(--theme-button-height, var(--theme-control-height))",
  "--input-radius": "var(--theme-input-radius, var(--radius-md))",
  "--input-height": "var(--theme-input-height, var(--theme-control-height))",
  "--card-radius": "var(--theme-card-radius, var(--radius-lg))",
  "--select-radius": "var(--theme-select-radius, var(--radius-md))",
  "--table-radius": "var(--theme-table-radius, var(--radius-md))",
  "--textarea-min-height": "var(--theme-textarea-min-height, 6rem)",
  "--tooltip-radius": "var(--theme-tooltip-radius, var(--radius-md))",
  "--dropdown-radius": "var(--theme-popup-radius, var(--radius-lg))",

  "--button-primary-bg": "var(--theme-button-primary, var(--primary))",
  "--button-primary-text": "var(--theme-button-primary-text, var(--primary-contrast))",
  "--button-primary-border": "var(--theme-button-primary, var(--primary))",
  "--button-primary-hover-bg": "var(--theme-button-primary-hover, var(--primary-hover))",
  "--button-primary-focus-ring": "var(--focus, var(--primary))",
  "--button-primary-active-bg": "var(--primary-hover)",
  "--button-primary-disabled-bg": "var(--secondary-surface)",
  "--button-primary-shadow": "var(--theme-button-shadow, none)",
  "--button-group-divider": "var(--border)",
  "--toggle-button-bg": "var(--secondary-surface)",
  "--toggle-button-selected-bg": "var(--primary-light)",
  "--toggle-button-text": "var(--foreground)",
  "--input-background": "var(--theme-input-bg, var(--card))",
  "--input-text": "var(--theme-input-fg, var(--foreground))",
  "--input-placeholder": "var(--theme-input-placeholder, var(--muted))",
  "--input-border": "var(--theme-input-border-color, var(--border))",
  "--input-focus-border": "var(--theme-input-focus-color, var(--primary))",
  "--input-error-border": "var(--theme-input-error, var(--danger))",
  "--input-success-border": "var(--theme-input-success, var(--success))",
  "--input-icon-color": "var(--muted)",
  "--input-disabled-background": "var(--secondary-surface)",
  "--select-background": "var(--theme-input-bg, var(--card))",
  "--select-text": "var(--theme-input-fg, var(--foreground))",
  "--select-border": "var(--theme-input-border-color, var(--border))",
  "--select-menu-bg": "var(--card)",
  "--select-menu-text": "var(--foreground)",
  "--textarea-background": "var(--theme-input-bg, var(--card))",
  "--textarea-text": "var(--theme-input-fg, var(--foreground))",
  "--textarea-border": "var(--theme-input-border-color, var(--border))",
  "--checkbox-background": "var(--card)",
  "--checkbox-checked-bg": "var(--primary)",
  "--checkbox-border": "var(--border)",
  "--switch-track": "var(--secondary-surface)",
  "--switch-active-track": "var(--primary)",
  "--switch-thumb": "var(--card)",
  "--radio-border": "var(--border)",
  "--radio-selected": "var(--primary)",
  "--card-background": "var(--card)",
  "--card-text": "var(--foreground)",
  "--card-border": "var(--theme-card-border-color, var(--border))",
  "--card-header-background": "transparent",
  "--card-footer-background": "transparent",
  "--card-shadow": "var(--theme-card-shadow, var(--shadow-card-value))",
  "--table-header-bg": "var(--theme-table-header-bg, var(--surface))",
  "--table-header-text": "var(--theme-table-header-fg, var(--muted))",
  "--table-row-bg": "var(--theme-table-body-bg, var(--card))",
  "--table-alt-row-bg": "var(--theme-table-alt-bg, var(--surface))",
  "--table-row-hover": "var(--theme-table-hover-bg, var(--surface))",
  "--table-selected-row": "var(--primary-light)",
  "--table-border": "var(--theme-table-border-color, var(--border))",
  "--table-status-success": "var(--success)",
  "--table-status-warning": "var(--warning)",
  "--table-status-danger": "var(--danger)",
  "--table-status-info": "var(--info)",
  "--badge-background": "var(--secondary-surface)",
  "--badge-text": "var(--muted)",
  "--badge-border": "var(--border)",
  "--badge-success": "var(--success)",
  "--badge-warning": "var(--warning)",
  "--badge-danger": "var(--danger)",
  "--badge-info": "var(--info)",
  "--avatar-background": "var(--primary-light)",
  "--avatar-text": "var(--primary)",
  "--pagination-background": "var(--card)",
  "--pagination-text": "var(--muted)",
  "--pagination-active-bg": "var(--primary)",
  "--pagination-active-text": "var(--primary-contrast)",
  "--pagination-border": "var(--border)",
  "--progress-track": "var(--secondary-surface)",
  "--progress-fill": "var(--primary)",
  "--alert-background": "var(--info-bg)",
  "--alert-text": "var(--info)",
  "--alert-border": "var(--info)",
  "--alert-icon": "var(--info)",
  "--toast-success-bg": "var(--success-bg)",
  "--toast-success-text": "var(--success)",
  "--toast-success-icon": "var(--success)",
  "--toast-error-bg": "var(--danger-bg)",
  "--toast-error-text": "var(--danger)",
  "--toast-error-icon": "var(--danger)",
  "--toast-warning-bg": "var(--warning-bg)",
  "--toast-warning-text": "var(--warning)",
  "--toast-warning-icon": "var(--warning)",
  "--toast-info-bg": "var(--info-bg)",
  "--toast-info-text": "var(--info)",
  "--toast-info-icon": "var(--info)",
  "--toast-border": "var(--border)",
  "--toast-shadow": "var(--shadow-md-value)",
  "--skeleton-base": "var(--secondary-surface)",
  "--skeleton-highlight": "var(--surface)",
  "--spinner-color": "var(--primary)",
  "--modal-background": "var(--card)",
  "--modal-text": "var(--foreground)",
  "--modal-header-background": "transparent",
  "--modal-footer-background": "transparent",
  "--modal-border": "var(--border)",
  "--modal-shadow": "var(--shadow-lift-value)",
  "--modal-backdrop": "var(--overlay)",
  "--modal-animation": "studioFadeIn",
  "--toast-animation": "studioSlideIn",
  "--dropdown-background": "var(--card)",
  "--dropdown-text": "var(--foreground)",
  "--dropdown-border": "var(--border)",
  "--dropdown-hover-bg": "var(--surface)",
  "--tooltip-background": "var(--foreground)",
  "--tooltip-text": "var(--background)",
  "--drawer-background": "var(--card)",
  "--drawer-text": "var(--foreground)",
  "--drawer-border": "var(--border)",
  "--tabs-background": "var(--secondary-surface)",
  "--tabs-text": "var(--muted)",
  "--tabs-active-bg": "var(--card)",
  "--tabs-active-text": "var(--primary)",
  "--tabs-border": "var(--border)",
  "--breadcrumbs-text": "var(--muted)",
  "--breadcrumbs-current": "var(--foreground)",

  /* Responsive variables — every shared component reads these. */
  "--responsive-touch-target": "44px",
  "--responsive-touch-target-touch": "48px",
  "--button-mobile-min-height": "var(--responsive-touch-target, 44px)",
  "--button-mobile-label": "wrap",
  "--card-mobile-padding": "var(--theme-card-padding, 1.25rem)",
  "--card-mobile-radius": "var(--radius-lg)",
  "--stat-card-mobile-padding": "var(--theme-card-padding, 1.25rem)",
  "--input-mobile-font-size": "16px",
  "--badge-mobile-max-width": "100%",
  "--table-mobile-overflow": "auto",
  "--data-table-mobile-scroll": "auto",
  "--tabs-mobile-scroll": "auto",
  "--toast-mobile-inset": "0.5rem",
  "--modal-mobile-inset": "0.5rem",
  "--dialog-mobile-width": "calc(100vw - 1rem)",
  "--sheet-mobile-width": "100vw",
  "--numpad-mobile-key-height": "var(--responsive-touch-target-touch, 48px)",
  "--stepper-mobile-target": "var(--responsive-touch-target, 44px)",
  "--empty-state-mobile-padding": "1rem",
  "--skeleton-mobile-radius": "var(--radius-md)",
  "--command-palette-mobile-width": "calc(100vw - 1rem)",
  "--stat-card-metric-size": "var(--font-size-metric)",
  "--empty-state-icon-size": "40px",
  "--empty-state-title-size": "14px",
  "--numpad-gap": "6px",
  "--numpad-key-radius": "var(--radius-md)",
  "--stepper-size": "36px",
  "--command-palette-radius": "var(--radius-lg)",

  /* App shell, bento surfaces and POS surfaces are first-class components. */
  "--sv-sidebar-bg": "var(--card)",
  "--sv-sidebar-fg": "var(--foreground)",
  "--sv-nav-active-bg": "var(--primary-light)",
  "--sv-nav-active-fg": "var(--primary)",
  "--sv-topbar-bg": "var(--card)",
  "--sv-topbar-height": "56px",
  "--sv-mobile-nav-height": "56px",
  "--sv-radius": "var(--radius-lg)",
  "--sv-bento-bg": "var(--card)",
  "--sv-bento-border": "var(--border)",
  "--sv-bento-radius": "var(--radius-lg)",
  "--sv-bento-gap": "16px",
  "--pos-header-bg": "var(--teal-950)",
  "--pos-header-fg": "var(--teal-50)",
  "--pos-cart-width": "320px",
  "--pos-cart-width-lg": "380px",
  "--pos-grid-gap": "12px",
  "--pos-radius": "var(--radius-lg)",

  /* Legacy deck surfaces used by the older admin/report pages. */
  "--deck-panel-bg": "var(--card)",
  "--deck-panel-border": "var(--border)",
  "--deck-panel-radius": "var(--radius-md)",
  "--deck-table-header-bg": "var(--surface)",
  "--deck-table-border": "var(--border)",
  "--deck-title-size": "24px",
  "--deck-eyebrow-color": "var(--primary)",
  "--deck-metric-size": "28px",
};

const numberProp = (
  key: string,
  label: string,
  section: ComponentPropertySection,
  cssVar: string,
  defaultValue: number,
  min: number,
  max: number,
  unit = "px",
  darkFallback?: number
): ComponentPropertyDefinition => ({
  key,
  label,
  section,
  type: "number",
  cssVar,
  defaultValue,
  darkFallback,
  // Every pixel-based control shares the same 0–99 px range so spacing can be
  // reduced all the way to zero. Non-pixel controls (%, ms, weight) keep their
  // meaningful domain-specific ranges.
  min: unit === "px" ? 0 : min,
  max: unit === "px" ? 99 : max,
  step: 1,
  unit,
});

const colorProp = (
  key: string,
  label: string,
  cssVar: string,
  defaultValue: string,
  darkFallback?: string,
  section: ComponentPropertySection = "colors"
): ComponentPropertyDefinition => ({
  key,
  label,
  section,
  type: "color",
  cssVar,
  defaultValue,
  darkFallback,
});

const choiceProp = (
  key: string,
  label: string,
  section: ComponentPropertySection,
  target: { cssVar?: string; attribute?: string },
  defaultValue: string,
  options: ComponentPropertyOption[],
  toCss?: (value: ComponentThemeValue) => string
): ComponentPropertyDefinition => ({
  key,
  label,
  section,
  type: "select",
  defaultValue,
  ...target,
  options,
  toCss,
});

const booleanProp = (
  key: string,
  label: string,
  section: ComponentPropertySection,
  cssVar: string,
  defaultValue: boolean,
  toCss?: (value: ComponentThemeValue) => string
): ComponentPropertyDefinition => ({
  key,
  label,
  section,
  type: "boolean",
  cssVar,
  defaultValue,
  toCss: toCss ?? ((value) => (value ? "1" : "0")),
});

const responsiveNumberProp = (
  key: string,
  label: string,
  cssVar: string,
  defaultValue: number,
): ComponentPropertyDefinition =>
  numberProp(key, label, "responsive", cssVar, defaultValue, 32, 72);

const responsiveChoiceProp = (
  key: string,
  label: string,
  cssVar: string,
  defaultValue: string,
  options: ComponentPropertyOption[],
): ComponentPropertyDefinition =>
  choiceProp(key, label, "responsive", { cssVar }, defaultValue, options);

export const COMPONENT_CATEGORIES: Array<{
  id: ComponentCategoryId;
  label: string;
  description: string;
}> = [
  { id: "actions", label: "Actions", description: "Buttons and action controls" },
  { id: "forms", label: "Forms", description: "Inputs and selection controls" },
  { id: "data", label: "Data display", description: "Cards, tables and collections" },
  { id: "feedback", label: "Feedback", description: "Status and notification components" },
  { id: "overlays", label: "Overlays", description: "Modal and transient surfaces" },
  { id: "navigation", label: "Navigation", description: "Tabs and wayfinding" },
];

export const COMPONENTS = [
  {
    id: "button",
    label: "Button",
    category: "actions",
    description: "Primary action control used across POS workflows.",
    states: ["normal", "hover", "focus", "active", "disabled", "loading"],
    properties: [
      numberProp("radius", "Radius", "borders", "--button-primary-radius", 10, 0, 28),
      numberProp("height", "Height", "dimensions", "--button-height", 40, 28, 56),
      numberProp("width", "Width", "dimensions", "--button-width", 0, 0, 480),
      numberProp("paddingX", "Horizontal padding", "spacing", "--button-padding-x", 16, 4, 32),
      numberProp("fontSize", "Font size", "typography", "--button-font-size", 14, 10, 20),
      colorProp("background", "Background", "--button-primary-bg", SKYVIEW_TOKENS.color.teal[600], SKYVIEW_TOKENS.color.teal[300]),
      colorProp("textColor", "Text color", "--button-primary-text", "#ffffff", SKYVIEW_TOKENS.color.neutral[950]),
      colorProp("borderColor", "Border color", "--button-primary-border", SKYVIEW_TOKENS.color.teal[600], SKYVIEW_TOKENS.color.teal[300], "borders"),
      choiceProp("shadow", "Shadow", "shadows", { cssVar: "--button-primary-shadow" }, "none", SHADOW_OPTIONS, shadowCss),
      colorProp("hoverBackground", "Hover background", "--button-primary-hover-bg", SKYVIEW_TOKENS.color.teal[700], SKYVIEW_TOKENS.color.teal[200], "interaction"),
      colorProp("focusRing", "Focus ring", "--button-primary-focus-ring", SKYVIEW_TOKENS.color.teal[600], SKYVIEW_TOKENS.color.teal[300], "interaction"),
      colorProp("activeBackground", "Active background", "--button-primary-active-bg", SKYVIEW_TOKENS.color.teal[800], SKYVIEW_TOKENS.color.teal[200], "interaction"),
      colorProp("disabledBackground", "Disabled background", "--button-primary-disabled-bg", SKYVIEW_TOKENS.color.neutral[200], SKYVIEW_TOKENS.color.neutral[700], "interaction"),
      numberProp("iconGap", "Icon spacing", "spacing", "--button-icon-gap", 8, 0, 24),
      numberProp("loadingOpacity", "Loading opacity", "interaction", "--button-loading-opacity", 70, 30, 100, "%"),
      responsiveNumberProp("mobileMinHeight", "Mobile min height", "--button-mobile-min-height", 44),
      responsiveChoiceProp("mobileLabel", "Long label on mobile", "--button-mobile-label", "normal", [
        { value: "normal", label: "Wrap" },
        { value: "nowrap", label: "Ellipsis" },
      ]),
    ],
  },
  {
    id: "buttonGroup",
    label: "Button group",
    category: "actions",
    description: "Grouped actions from the shared ButtonGroup component.",
    states: ["normal", "disabled", "loading"],
    properties: [
      numberProp("radius", "Radius", "borders", "--button-group-radius", 10, 0, 24),
      numberProp("gap", "Gap", "spacing", "--button-group-gap", 4, 0, 20),
      colorProp("divider", "Divider", "--button-group-divider", SKYVIEW_TOKENS.color.neutral[200], SKYVIEW_TOKENS.color.neutral[700], "borders"),
    ],
  },
  {
    id: "toggleButton",
    label: "Toggle button",
    category: "actions",
    description: "Shared ToggleButton and CloseButton controls.",
    states: ["normal", "selected", "disabled"],
    properties: [
      numberProp("radius", "Radius", "borders", "--toggle-button-radius", 8, 0, 24),
      colorProp("background", "Background", "--toggle-button-bg", SKYVIEW_TOKENS.color.neutral[100], SKYVIEW_TOKENS.color.neutral[800]),
      colorProp("selectedBackground", "Selected background", "--toggle-button-selected-bg", SKYVIEW_TOKENS.color.teal[100], SKYVIEW_TOKENS.color.teal[950], "interaction"),
      colorProp("text", "Text color", "--toggle-button-text", SKYVIEW_TOKENS.color.neutral[700], SKYVIEW_TOKENS.color.neutral[300]),
    ],
  },
  {
    id: "input",
    label: "Input",
    category: "forms",
    description: "Shared text field used in forms and tables.",
    states: ["empty", "filled", "hover", "focus", "disabled", "readOnly", "error", "success"],
    properties: [
      numberProp("radius", "Radius", "borders", "--input-radius", 10, 0, 24),
      numberProp("height", "Height", "dimensions", "--input-height", 40, 30, 56),
      numberProp("paddingX", "Horizontal padding", "spacing", "--input-padding", 12, 4, 28),
      colorProp("background", "Background", "--input-background", "#ffffff", SKYVIEW_TOKENS.color.neutral[900]),
      colorProp("text", "Text color", "--input-text", SKYVIEW_TOKENS.color.neutral[950], SKYVIEW_TOKENS.color.neutral[50]),
      colorProp("placeholder", "Placeholder", "--input-placeholder", SKYVIEW_TOKENS.color.neutral[500]),
      colorProp("border", "Border", "--input-border", SKYVIEW_TOKENS.color.neutral[200], SKYVIEW_TOKENS.color.neutral[700], "borders"),
      colorProp("focusBorder", "Focus border", "--input-focus-border", SKYVIEW_TOKENS.color.teal[600], SKYVIEW_TOKENS.color.teal[300], "interaction"),
      colorProp("errorBorder", "Error border", "--input-error-border", SKYVIEW_TOKENS.color.danger.light, SKYVIEW_TOKENS.color.danger.dark, "interaction"),
      colorProp("successBorder", "Success border", "--input-success-border", SKYVIEW_TOKENS.color.success.light, SKYVIEW_TOKENS.color.success.dark, "interaction"),
      numberProp("width", "Width", "dimensions", "--input-width", 100, 25, 100, "%"),
      numberProp("fontSize", "Font size", "typography", "--input-font-size", 14, 10, 20),
      colorProp("iconColor", "Icon color", "--input-icon-color", SKYVIEW_TOKENS.color.neutral[500], SKYVIEW_TOKENS.color.neutral[400]),
      colorProp("disabledBackground", "Disabled background", "--input-disabled-background", SKYVIEW_TOKENS.color.neutral[100], SKYVIEW_TOKENS.color.neutral[800], "interaction"),
      numberProp("mobileFontSize", "Mobile font size", "responsive", "--input-mobile-font-size", 16, 14, 20),
    ],
  },
  {
    id: "select",
    label: "Select",
    category: "forms",
    description: "Shared Select and ComboBox controls.",
    states: ["normal", "open", "focus", "disabled", "error"],
    properties: [
      numberProp("radius", "Radius", "borders", "--select-radius", 10, 0, 24),
      numberProp("height", "Height", "dimensions", "--select-height", 40, 30, 56),
      colorProp("background", "Background", "--select-background", "#ffffff", SKYVIEW_TOKENS.color.neutral[900]),
      colorProp("text", "Text color", "--select-text", SKYVIEW_TOKENS.color.neutral[950], SKYVIEW_TOKENS.color.neutral[50]),
      colorProp("border", "Border", "--select-border", SKYVIEW_TOKENS.color.neutral[200], SKYVIEW_TOKENS.color.neutral[700], "borders"),
      colorProp("menuBackground", "Menu background", "--select-menu-bg", "#ffffff", SKYVIEW_TOKENS.color.neutral[900]),
      colorProp("menuText", "Menu text", "--select-menu-text", SKYVIEW_TOKENS.color.neutral[950], SKYVIEW_TOKENS.color.neutral[50]),
    ],
  },
  {
    id: "textarea",
    label: "Textarea",
    category: "forms",
    description: "Shared TextArea control for long-form notes.",
    states: ["empty", "filled", "focus", "disabled", "error"],
    properties: [
      numberProp("radius", "Radius", "borders", "--textarea-radius", 10, 0, 24),
      numberProp("minHeight", "Minimum height", "dimensions", "--textarea-min-height", 96, 48, 320),
      colorProp("background", "Background", "--textarea-background", "#ffffff", SKYVIEW_TOKENS.color.neutral[900]),
      colorProp("text", "Text color", "--textarea-text", SKYVIEW_TOKENS.color.neutral[950], SKYVIEW_TOKENS.color.neutral[50]),
      colorProp("border", "Border", "--textarea-border", SKYVIEW_TOKENS.color.neutral[200], SKYVIEW_TOKENS.color.neutral[700], "borders"),
    ],
  },
  {
    id: "checkbox",
    label: "Checkbox",
    category: "forms",
    description: "Shared Checkbox control and checkbox groups.",
    states: ["unchecked", "checked", "indeterminate", "disabled"],
    properties: [
      numberProp("size", "Size", "dimensions", "--checkbox-size", 16, 12, 32),
      numberProp("radius", "Radius", "borders", "--checkbox-radius", 4, 0, 12),
      colorProp("background", "Background", "--checkbox-background", "#ffffff", SKYVIEW_TOKENS.color.neutral[900]),
      colorProp("checkedBackground", "Checked background", "--checkbox-checked-bg", SKYVIEW_TOKENS.color.teal[600], SKYVIEW_TOKENS.color.teal[300], "interaction"),
      colorProp("border", "Border", "--checkbox-border", SKYVIEW_TOKENS.color.neutral[400], SKYVIEW_TOKENS.color.neutral[500], "borders"),
    ],
  },
  {
    id: "switch",
    label: "Switch",
    category: "forms",
    description: "Shared accessible Switch control.",
    states: ["off", "on", "disabled"],
    properties: [
      numberProp("width", "Width", "dimensions", "--switch-width", 36, 28, 64),
      numberProp("height", "Height", "dimensions", "--switch-height", 20, 16, 36),
      colorProp("track", "Track", "--switch-track", SKYVIEW_TOKENS.color.neutral[300], SKYVIEW_TOKENS.color.neutral[600]),
      colorProp("activeTrack", "Active track", "--switch-active-track", SKYVIEW_TOKENS.color.teal[600], SKYVIEW_TOKENS.color.teal[300], "interaction"),
      colorProp("thumb", "Thumb", "--switch-thumb", "#ffffff", SKYVIEW_TOKENS.color.neutral[50]),
    ],
  },
  {
    id: "radio",
    label: "Radio button",
    category: "forms",
    description: "Shared RadioGroup and Radio controls.",
    states: ["unselected", "selected", "disabled"],
    properties: [
      numberProp("size", "Size", "dimensions", "--radio-size", 16, 12, 32),
      colorProp("border", "Border", "--radio-border", SKYVIEW_TOKENS.color.neutral[400], SKYVIEW_TOKENS.color.neutral[500], "borders"),
      colorProp("selected", "Selected color", "--radio-selected", SKYVIEW_TOKENS.color.teal[600], SKYVIEW_TOKENS.color.teal[300], "interaction"),
    ],
  },
  {
    id: "card",
    label: "Card",
    category: "data",
    description: "Shared Card family used by dashboards and settings.",
    states: ["default", "hover", "selected", "active", "disabled"],
    properties: [
      numberProp("radius", "Radius", "borders", "--card-radius", 14, 0, 28),
      numberProp("padding", "Padding", "spacing", "--card-padding", 20, 8, 40),
      colorProp("background", "Background", "--card-background", "#ffffff", SKYVIEW_TOKENS.color.neutral[900]),
      colorProp("text", "Text color", "--card-text", SKYVIEW_TOKENS.color.neutral[950], SKYVIEW_TOKENS.color.neutral[50]),
      colorProp("borderColor", "Border color", "--card-border", SKYVIEW_TOKENS.color.neutral[200], SKYVIEW_TOKENS.color.neutral[700], "borders"),
      numberProp("borderWidth", "Border width", "borders", "--card-border-width", 1, 0, 4),
      numberProp("opacity", "Opacity", "appearance", "--card-opacity", 100, 20, 100, "%"),
      choiceProp("shadow", "Shadow", "shadows", { cssVar: "--card-shadow" }, "md", SHADOW_OPTIONS, shadowCss),
      colorProp("headerBackground", "Header background", "--card-header-background", "transparent", "transparent"),
      colorProp("footerBackground", "Footer background", "--card-footer-background", "transparent", "transparent"),
      choiceProp("hoverEffect", "Hover effect", "interaction", { attribute: "data-card-hover-effect" }, "none", [
        { value: "none", label: "None" },
        { value: "tint", label: "Tint" },
        { value: "border", label: "Border" },
        { value: "lift", label: "Elevate" },
      ]),
      numberProp("titleSize", "Title size", "typography", "--card-title-size", 16, 12, 28),
      numberProp("descriptionSize", "Description size", "typography", "--card-description-size", 14, 10, 20),
      responsiveNumberProp("mobilePadding", "Mobile padding", "--card-mobile-padding", 16),
      responsiveChoiceProp("mobileRadius", "Mobile radius", "--card-mobile-radius", "var(--radius-lg)", [
        { value: "var(--radius-sm)", label: "Small" },
        { value: "var(--radius-md)", label: "Medium" },
        { value: "var(--radius-lg)", label: "Large" },
      ]),
    ],
  },
  {
    id: "table",
    label: "Table",
    category: "data",
    description: "Shared Table and DataTable primitives.",
    states: ["default", "hoverRow", "selectedRow", "striped", "loading", "empty", "error"],
    properties: [
      colorProp("headerBackground", "Header color", "--table-header-bg", SKYVIEW_TOKENS.color.neutral[50], SKYVIEW_TOKENS.color.neutral[800]),
      colorProp("headerText", "Header text", "--table-header-text", SKYVIEW_TOKENS.color.neutral[600], SKYVIEW_TOKENS.color.neutral[300]),
      colorProp("rowBackground", "Row background", "--table-row-bg", "#ffffff", SKYVIEW_TOKENS.color.neutral[900]),
      colorProp("altRowBackground", "Striped row background", "--table-alt-row-bg", SKYVIEW_TOKENS.color.neutral[50], SKYVIEW_TOKENS.color.neutral[950]),
      colorProp("hoverRow", "Hover row", "--table-row-hover", SKYVIEW_TOKENS.color.teal[50], SKYVIEW_TOKENS.color.neutral[800], "interaction"),
      colorProp("selectedRow", "Selected row", "--table-selected-row", SKYVIEW_TOKENS.color.teal[100], SKYVIEW_TOKENS.color.teal[950], "interaction"),
      colorProp("borderColor", "Border color", "--table-border", SKYVIEW_TOKENS.color.neutral[200], SKYVIEW_TOKENS.color.neutral[700], "borders"),
      numberProp("cellPadding", "Cell padding", "spacing", "--table-cell-padding", 12, 4, 28),
      numberProp("radius", "Radius", "borders", "--table-radius", 10, 0, 24),
      numberProp("headerHeight", "Header height", "dimensions", "--table-header-height", 36, 28, 64),
      numberProp("rowHeight", "Row height", "dimensions", "--table-row-height", 44, 32, 80),
      numberProp("headerFontSize", "Header font size", "typography", "--table-text-size", 12, 9, 18),
      colorProp("success", "Success status", "--table-status-success", SKYVIEW_TOKENS.color.success.light, SKYVIEW_TOKENS.color.success.dark),
      colorProp("warning", "Warning status", "--table-status-warning", SKYVIEW_TOKENS.color.warning.light, SKYVIEW_TOKENS.color.warning.dark),
      colorProp("danger", "Danger status", "--table-status-danger", SKYVIEW_TOKENS.color.danger.light, SKYVIEW_TOKENS.color.danger.dark),
      colorProp("info", "Info status", "--table-status-info", SKYVIEW_TOKENS.color.teal[600], SKYVIEW_TOKENS.color.teal[200]),
      responsiveChoiceProp("mobileScroll", "Mobile scroll", "--table-mobile-overflow", "auto", [
        { value: "auto", label: "Scroll" },
        { value: "scroll", label: "Always scroll" },
      ]),
    ],
  },
  {
    id: "badge",
    label: "Badge",
    category: "data",
    description: "Shared Badge and Tag components.",
    states: ["neutral", "success", "warning", "danger", "info", "outline"],
    properties: [
      colorProp("background", "Background", "--badge-background", SKYVIEW_TOKENS.color.neutral[100], SKYVIEW_TOKENS.color.neutral[800]),
      colorProp("text", "Text color", "--badge-text", SKYVIEW_TOKENS.color.neutral[600], SKYVIEW_TOKENS.color.neutral[300]),
      colorProp("border", "Border color", "--badge-border", SKYVIEW_TOKENS.color.neutral[200], SKYVIEW_TOKENS.color.neutral[700], "borders"),
      colorProp("success", "Success color", "--badge-success", SKYVIEW_TOKENS.color.success.light, SKYVIEW_TOKENS.color.success.dark),
      colorProp("warning", "Warning color", "--badge-warning", SKYVIEW_TOKENS.color.warning.light, SKYVIEW_TOKENS.color.warning.dark),
      colorProp("danger", "Danger color", "--badge-danger", SKYVIEW_TOKENS.color.danger.light, SKYVIEW_TOKENS.color.danger.dark),
      colorProp("info", "Info color", "--badge-info", SKYVIEW_TOKENS.color.teal[600], SKYVIEW_TOKENS.color.teal[200]),
      numberProp("radius", "Radius", "borders", "--badge-radius", 999, 0, 999),
      numberProp("paddingX", "Horizontal padding", "spacing", "--badge-padding-x", 8, 2, 20),
      numberProp("paddingY", "Vertical padding", "spacing", "--badge-padding-y", 2, 0, 12),
      numberProp("fontSize", "Font size", "typography", "--badge-font-size", 12, 9, 18),
      responsiveChoiceProp("mobileMaxWidth", "Mobile max width", "--badge-mobile-max-width", "100%", [
        { value: "100%", label: "Fit container" },
        { value: "none", label: "Natural" },
      ]),
    ],
  },
  {
    id: "avatar",
    label: "Avatar",
    category: "data",
    description: "Shared Avatar and AvatarGroup components.",
    states: ["image", "initials", "group"],
    properties: [
      numberProp("size", "Size", "dimensions", "--avatar-size", 36, 24, 72),
      numberProp("radius", "Radius", "borders", "--avatar-radius", 999, 0, 999),
      colorProp("background", "Background", "--avatar-background", SKYVIEW_TOKENS.color.teal[100], SKYVIEW_TOKENS.color.teal[950]),
      colorProp("text", "Text color", "--avatar-text", SKYVIEW_TOKENS.color.teal[700], SKYVIEW_TOKENS.color.teal[200]),
    ],
  },
  {
    id: "pagination",
    label: "Pagination",
    category: "data",
    description: "Shared Pagination control.",
    states: ["normal", "hover", "active", "disabled"],
    properties: [
      numberProp("radius", "Radius", "borders", "--pagination-radius", 8, 0, 24),
      colorProp("background", "Background", "--pagination-background", "#ffffff", SKYVIEW_TOKENS.color.neutral[900]),
      colorProp("text", "Text color", "--pagination-text", SKYVIEW_TOKENS.color.neutral[600], SKYVIEW_TOKENS.color.neutral[300]),
      colorProp("activeBackground", "Active background", "--pagination-active-bg", SKYVIEW_TOKENS.color.teal[600], SKYVIEW_TOKENS.color.teal[300], "interaction"),
      colorProp("activeText", "Active text", "--pagination-active-text", "#ffffff", SKYVIEW_TOKENS.color.neutral[950], "interaction"),
      colorProp("border", "Border color", "--pagination-border", SKYVIEW_TOKENS.color.neutral[200], SKYVIEW_TOKENS.color.neutral[700], "borders"),
    ],
  },
  {
    id: "progress",
    label: "Progress",
    category: "feedback",
    description: "Shared Progress, ProgressBar and Meter controls.",
    states: ["indeterminate", "partial", "complete", "error"],
    properties: [
      numberProp("radius", "Radius", "borders", "--progress-radius", 999, 0, 999),
      numberProp("height", "Height", "dimensions", "--progress-height", 8, 4, 24),
      colorProp("track", "Track", "--progress-track", SKYVIEW_TOKENS.color.neutral[200], SKYVIEW_TOKENS.color.neutral[700]),
      colorProp("fill", "Fill", "--progress-fill", SKYVIEW_TOKENS.color.teal[600], SKYVIEW_TOKENS.color.teal[300]),
    ],
  },
  {
    id: "alert",
    label: "Alert",
    category: "feedback",
    description: "Shared Alert component for inline feedback.",
    states: ["info", "success", "warning", "danger"],
    properties: [
      numberProp("radius", "Radius", "borders", "--alert-radius", 10, 0, 24),
      colorProp("background", "Background", "--alert-background", SKYVIEW_TOKENS.color.teal[50], SKYVIEW_TOKENS.color.teal[950]),
      colorProp("text", "Text color", "--alert-text", SKYVIEW_TOKENS.color.teal[950], SKYVIEW_TOKENS.color.teal[200]),
      colorProp("border", "Border color", "--alert-border", SKYVIEW_TOKENS.color.teal[200], SKYVIEW_TOKENS.color.teal[700], "borders"),
      colorProp("icon", "Icon color", "--alert-icon", SKYVIEW_TOKENS.color.teal[600], SKYVIEW_TOKENS.color.teal[200]),
    ],
  },
  {
    id: "toast",
    label: "Toast",
    category: "feedback",
    description: "Shared toast notifications triggered by the application.",
    states: ["success", "error", "warning", "info", "action", "progress"],
    properties: [
      colorProp("successBackground", "Success background", "--toast-success-bg", SKYVIEW_TOKENS.color.success.light, SKYVIEW_TOKENS.color.teal[950]),
      colorProp("successText", "Success text", "--toast-success-text", SKYVIEW_TOKENS.color.success.light, SKYVIEW_TOKENS.color.success.dark),
      colorProp("successIcon", "Success icon", "--toast-success-icon", SKYVIEW_TOKENS.color.success.light, SKYVIEW_TOKENS.color.success.dark),
      colorProp("errorBackground", "Error background", "--toast-error-bg", SKYVIEW_TOKENS.color.danger.light, SKYVIEW_TOKENS.color.neutral[950]),
      colorProp("errorText", "Error text", "--toast-error-text", SKYVIEW_TOKENS.color.danger.light, SKYVIEW_TOKENS.color.danger.dark),
      colorProp("errorIcon", "Error icon", "--toast-error-icon", SKYVIEW_TOKENS.color.danger.light, SKYVIEW_TOKENS.color.danger.dark),
      colorProp("warningBackground", "Warning background", "--toast-warning-bg", SKYVIEW_TOKENS.color.warning.light, SKYVIEW_TOKENS.color.neutral[950]),
      colorProp("warningText", "Warning text", "--toast-warning-text", SKYVIEW_TOKENS.color.warning.light, SKYVIEW_TOKENS.color.warning.dark),
      colorProp("warningIcon", "Warning icon", "--toast-warning-icon", SKYVIEW_TOKENS.color.warning.light, SKYVIEW_TOKENS.color.warning.dark),
      colorProp("infoBackground", "Information background", "--toast-info-bg", SKYVIEW_TOKENS.color.teal[50], SKYVIEW_TOKENS.color.teal[950]),
      colorProp("infoText", "Information text", "--toast-info-text", SKYVIEW_TOKENS.color.teal[700], SKYVIEW_TOKENS.color.teal[200]),
      colorProp("infoIcon", "Information icon", "--toast-info-icon", SKYVIEW_TOKENS.color.teal[600], SKYVIEW_TOKENS.color.teal[200]),
      colorProp("border", "Border color", "--toast-border", SKYVIEW_TOKENS.color.neutral[200], SKYVIEW_TOKENS.color.neutral[700], "borders"),
      numberProp("radius", "Radius", "borders", "--toast-radius", 12, 0, 24),
      choiceProp("shadow", "Shadow", "shadows", { cssVar: "--toast-shadow" }, "md", SHADOW_OPTIONS, shadowCss),
      numberProp("width", "Width", "dimensions", "--toast-width", 360, 240, 640),
      numberProp("padding", "Padding", "spacing", "--toast-padding", 14, 8, 28),
      choiceProp("position", "Position", "advanced", { attribute: "data-toast-position" }, "top-right", [
        { value: "top-right", label: "Top right" },
        { value: "top-center", label: "Top center" },
        { value: "bottom-right", label: "Bottom right" },
        { value: "bottom-left", label: "Bottom left" },
      ]),
      choiceProp("animation", "Animation", "advanced", { cssVar: "--toast-animation" }, "slide", ANIMATION_OPTIONS, animationCss),
      numberProp("duration", "Duration", "advanced", "--toast-duration", 5000, 1000, 15000, "ms"),
      booleanProp("closeButton", "Close button", "advanced", "--toast-close-button", true),
      booleanProp("progress", "Progress indicator", "advanced", "--toast-progress", true),
      booleanProp("action", "Action button", "advanced", "--toast-action-button", true),
      numberProp("mobileInset", "Mobile inset", "responsive", "--toast-mobile-inset", 8, 0, 32, "px"),
    ],
  },
  {
    id: "skeleton",
    label: "Skeleton",
    category: "feedback",
    description: "Shared Skeleton loading placeholders.",
    states: ["loading", "text", "card", "table"],
    properties: [
      numberProp("radius", "Radius", "borders", "--skeleton-radius", 6, 0, 24),
      colorProp("base", "Base color", "--skeleton-base", SKYVIEW_TOKENS.color.neutral[200], SKYVIEW_TOKENS.color.neutral[700]),
      colorProp("highlight", "Highlight", "--skeleton-highlight", SKYVIEW_TOKENS.color.neutral[50], SKYVIEW_TOKENS.color.neutral[600]),
      responsiveChoiceProp("mobileRadius", "Mobile radius", "--skeleton-mobile-radius", "var(--radius-md)", [
        { value: "var(--radius-sm)", label: "Small" },
        { value: "var(--radius-md)", label: "Medium" },
        { value: "var(--radius-lg)", label: "Large" },
      ]),
    ],
  },
  {
    id: "spinner",
    label: "Spinner",
    category: "feedback",
    description: "Shared Spinner used for pending states.",
    states: ["small", "medium", "large"],
    properties: [
      numberProp("size", "Size", "dimensions", "--spinner-size", 16, 12, 40),
      colorProp("color", "Color", "--spinner-color", SKYVIEW_TOKENS.color.teal[600], SKYVIEW_TOKENS.color.teal[300]),
    ],
  },
  {
    id: "modal",
    label: "Modal",
    category: "overlays",
    description: "Shared Dialog and Modal surfaces.",
    states: ["default", "confirmation", "loading", "error", "fullscreen", "destructive"],
    properties: [
      colorProp("background", "Background", "--modal-background", "#ffffff", SKYVIEW_TOKENS.color.neutral[900]),
      colorProp("text", "Text color", "--modal-text", SKYVIEW_TOKENS.color.neutral[950], SKYVIEW_TOKENS.color.neutral[50]),
      colorProp("headerBackground", "Header background", "--modal-header-background", "transparent", "transparent"),
      colorProp("footerBackground", "Footer background", "--modal-footer-background", "transparent", "transparent"),
      colorProp("borderColor", "Border color", "--modal-border", SKYVIEW_TOKENS.color.neutral[200], SKYVIEW_TOKENS.color.neutral[700], "borders"),
      numberProp("borderWidth", "Border width", "borders", "--modal-border-width", 1, 0, 4),
      numberProp("radius", "Radius", "borders", "--modal-radius", 16, 0, 32),
      numberProp("width", "Width", "dimensions", "--modal-width", 512, 320, 960),
      numberProp("maxWidth", "Maximum width", "dimensions", "--modal-max-width", 96, 60, 100, "%"),
      numberProp("padding", "Padding", "spacing", "--modal-padding", 24, 12, 48),
      choiceProp("shadow", "Shadow", "shadows", { cssVar: "--modal-shadow" }, "lg", SHADOW_OPTIONS, shadowCss),
      colorProp("backdrop", "Backdrop", "--modal-backdrop", SKYVIEW_TOKENS.color.neutral[950], SKYVIEW_TOKENS.color.neutral[950]),
      numberProp("backdropOpacity", "Backdrop opacity", "appearance", "--modal-backdrop-opacity", 58, 0, 100, "%"),
      choiceProp("animation", "Animation", "advanced", { cssVar: "--modal-animation" }, "fade", ANIMATION_OPTIONS, animationCss),
      numberProp("animationMs", "Animation speed", "advanced", "--modal-animation-ms", 220, 0, 800, "ms"),
      numberProp("mobileInset", "Mobile inset", "responsive", "--modal-mobile-inset", 8, 0, 32, "px"),
    ],
  },
  {
    id: "dropdown",
    label: "Dropdown",
    category: "overlays",
    description: "Shared Dropdown and Popover menus.",
    states: ["closed", "open", "selected", "disabled"],
    properties: [
      colorProp("background", "Background", "--dropdown-background", "#ffffff", SKYVIEW_TOKENS.color.neutral[900]),
      colorProp("text", "Text color", "--dropdown-text", SKYVIEW_TOKENS.color.neutral[950], SKYVIEW_TOKENS.color.neutral[50]),
      colorProp("border", "Border color", "--dropdown-border", SKYVIEW_TOKENS.color.neutral[200], SKYVIEW_TOKENS.color.neutral[700], "borders"),
      numberProp("radius", "Radius", "borders", "--dropdown-radius", 12, 0, 24),
      numberProp("itemHeight", "Item height", "dimensions", "--dropdown-item-height", 36, 28, 56),
      colorProp("hoverBackground", "Hover background", "--dropdown-hover-bg", SKYVIEW_TOKENS.color.neutral[100], SKYVIEW_TOKENS.color.neutral[800], "interaction"),
    ],
  },
  {
    id: "tooltip",
    label: "Tooltip",
    category: "overlays",
    description: "Shared Tooltip component.",
    states: ["hidden", "visible"],
    properties: [
      colorProp("background", "Background", "--tooltip-background", SKYVIEW_TOKENS.color.neutral[950], SKYVIEW_TOKENS.color.neutral[200]),
      colorProp("text", "Text color", "--tooltip-text", SKYVIEW_TOKENS.color.neutral[50], SKYVIEW_TOKENS.color.neutral[950]),
      numberProp("radius", "Radius", "borders", "--tooltip-radius", 8, 0, 20),
      numberProp("padding", "Padding", "spacing", "--tooltip-padding", 8, 4, 20),
      numberProp("fontSize", "Font size", "typography", "--tooltip-font-size", 12, 10, 16),
    ],
  },
  {
    id: "drawer",
    label: "Drawer",
    category: "overlays",
    description: "Shared Sheet and Drawer surfaces.",
    states: ["default", "nested", "loading"],
    properties: [
      colorProp("background", "Background", "--drawer-background", "#ffffff", SKYVIEW_TOKENS.color.neutral[900]),
      colorProp("text", "Text color", "--drawer-text", SKYVIEW_TOKENS.color.neutral[950], SKYVIEW_TOKENS.color.neutral[50]),
      colorProp("border", "Border color", "--drawer-border", SKYVIEW_TOKENS.color.neutral[200], SKYVIEW_TOKENS.color.neutral[700], "borders"),
      numberProp("width", "Width", "dimensions", "--drawer-width", 420, 280, 720),
      numberProp("radius", "Radius", "borders", "--drawer-radius", 0, 0, 24),
      responsiveChoiceProp("mobileWidth", "Mobile width", "--sheet-mobile-width", "100vw", [
        { value: "100vw", label: "Full width" },
        { value: "calc(100vw - 1rem)", label: "With inset" },
      ]),
    ],
  },
  {
    id: "tabs",
    label: "Tabs",
    category: "navigation",
    description: "Shared Tabs component.",
    states: ["default", "active", "disabled", "loading"],
    properties: [
      colorProp("background", "Background", "--tabs-background", SKYVIEW_TOKENS.color.neutral[100], SKYVIEW_TOKENS.color.neutral[800]),
      colorProp("text", "Text color", "--tabs-text", SKYVIEW_TOKENS.color.neutral[600], SKYVIEW_TOKENS.color.neutral[300]),
      colorProp("activeBackground", "Active background", "--tabs-active-bg", "#ffffff", SKYVIEW_TOKENS.color.neutral[950], "interaction"),
      colorProp("activeText", "Active text", "--tabs-active-text", SKYVIEW_TOKENS.color.teal[700], SKYVIEW_TOKENS.color.teal[200], "interaction"),
      colorProp("border", "Border color", "--tabs-border", SKYVIEW_TOKENS.color.neutral[200], SKYVIEW_TOKENS.color.neutral[700], "borders"),
      // The rail keeps the design-system capsule. "Pill radius" drives the
      // selected tab/indicator surface that actually defines the capsule look.
      numberProp("radius", "Rail radius", "borders", "--tabs-radius", 999, 0, 999),
      numberProp("tabRadius", "Pill radius", "borders", "--tabs-tab-radius", 999, 0, 999),
      // Real Tabs alignment is driven by the `data-align` attribute on the
      // shared Tabs root, not by the unused `--tabs-alignment` custom property.
      choiceProp("alignment", "Alignment", "advanced", { attribute: "data-align" }, "start", SELECT_ALIGN_OPTIONS),
      // Explicit-only root marker for production Tabs. `collectResolvedComponentAttributes`
      // always emits `data-align="start"` (the registry default) even with no user
      // override, so Tabs must NOT read that attribute. This marker's empty default
      // means "no saved override"; only a real user choice produces a valid value.
      {
        ...choiceProp(
          "alignmentOverride",
          "Alignment override",
          "advanced",
          { attribute: "data-tabs-alignment" },
          "",
          SELECT_ALIGN_OPTIONS
        ),
        internal: true,
      },
      responsiveChoiceProp("mobileScroll", "Mobile scroll", "--tabs-mobile-scroll", "auto", [
        { value: "auto", label: "Scroll tab strip" },
        { value: "hidden", label: "Clip tab strip" },
      ]),
    ],
  },
  {
    id: "verticalTabs",
    label: "Vertical tabs",
    category: "navigation",
    description: "Dedicated vertical navigation list with a clean selected-row marker.",
    states: ["default", "active", "disabled", "loading"],
    properties: [
      colorProp("background", "Background", "--vertical-tabs-background", SKYVIEW_TOKENS.color.neutral[100], SKYVIEW_TOKENS.color.neutral[800]),
      colorProp("text", "Text color", "--vertical-tabs-text", SKYVIEW_TOKENS.color.neutral[600], SKYVIEW_TOKENS.color.neutral[300]),
      colorProp("activeBackground", "Active background", "--vertical-tabs-active-bg", "#ffffff", SKYVIEW_TOKENS.color.neutral[950], "interaction"),
      colorProp("activeText", "Active text", "--vertical-tabs-active-text", SKYVIEW_TOKENS.color.teal[700], SKYVIEW_TOKENS.color.teal[200], "interaction"),
      colorProp("border", "Border color", "--vertical-tabs-border", SKYVIEW_TOKENS.color.neutral[200], SKYVIEW_TOKENS.color.neutral[700], "borders"),
      numberProp("radius", "List radius", "borders", "--vertical-tabs-radius", 12, 0, 99),
      numberProp("tabRadius", "Row radius", "borders", "--vertical-tabs-row-radius", 8, 0, 99),
    ],
  },
  {
    id: "breadcrumbs",
    label: "Breadcrumbs",
    category: "navigation",
    description: "Shared Breadcrumbs component.",
    states: ["default", "current", "disabled"],
    properties: [
      colorProp("text", "Text color", "--breadcrumbs-text", SKYVIEW_TOKENS.color.neutral[500], SKYVIEW_TOKENS.color.neutral[400]),
      colorProp("current", "Current page", "--breadcrumbs-current", SKYVIEW_TOKENS.color.neutral[950], SKYVIEW_TOKENS.color.neutral[50]),
      numberProp("fontSize", "Font size", "typography", "--breadcrumbs-font-size", 12, 10, 16),
      numberProp("gap", "Gap", "spacing", "--breadcrumbs-gap", 8, 2, 20),
    ],
  },
  {
    id: "statCard",
    label: "Stat card",
    category: "data",
    description: "KPI cards with large tabular numerals.",
    states: ["default", "loading", "positive", "negative"],
    properties: [
      numberProp("metricSize", "Metric size", "typography", "--stat-card-metric-size", 36, 20, 64),
      responsiveNumberProp("mobilePadding", "Mobile padding", "--stat-card-mobile-padding", 16),
      colorProp("background", "Background", "--card-background", "#ffffff", SKYVIEW_TOKENS.color.neutral[900]),
      colorProp("border", "Border color", "--card-border", SKYVIEW_TOKENS.color.neutral[200], SKYVIEW_TOKENS.color.neutral[700], "borders"),
    ],
  },
  {
    id: "dataTable",
    label: "Data table",
    category: "data",
    description: "Sortable, searchable table with sticky header and row actions.",
    states: ["default", "loading", "empty", "error", "selected"],
    properties: [
      responsiveChoiceProp("mobileScroll", "Mobile scroll", "--data-table-mobile-scroll", "auto", [
        { value: "auto", label: "Scroll" },
        { value: "scroll", label: "Always scroll" },
      ]),
      numberProp("rowHeight", "Row height", "dimensions", "--table-row-height", 44, 32, 80),
      colorProp("headerBackground", "Header background", "--table-header-bg", SKYVIEW_TOKENS.color.neutral[50], SKYVIEW_TOKENS.color.neutral[800]),
    ],
  },
  {
    id: "emptyState",
    label: "Empty state",
    category: "feedback",
    description: "Illustrated empty and error states with a primary action.",
    states: ["neutral", "danger", "compact"],
    properties: [
      responsiveNumberProp("mobilePadding", "Mobile padding", "--empty-state-mobile-padding", 16),
      numberProp("iconSize", "Icon size", "dimensions", "--empty-state-icon-size", 40, 24, 80),
      numberProp("titleSize", "Title size", "typography", "--empty-state-title-size", 14, 12, 24),
    ],
  },
  {
    id: "numpad",
    label: "Numpad",
    category: "actions",
    description: "Touch-first numeric entry with quick tender values.",
    states: ["default", "quick", "disabled"],
    properties: [
      responsiveNumberProp("mobileKeyHeight", "Mobile key height", "--numpad-mobile-key-height", 48),
      numberProp("gap", "Gap", "spacing", "--numpad-gap", 6, 2, 16),
      choiceProp("radius", "Key radius", "borders", { cssVar: "--numpad-key-radius" }, "var(--radius-md)", [
        { value: "var(--radius-sm)", label: "Small" },
        { value: "var(--radius-md)", label: "Medium" },
        { value: "var(--radius-lg)", label: "Large" },
      ]),
    ],
  },
  {
    id: "stepper",
    label: "Stepper",
    category: "actions",
    description: "Quantity stepper and ordered step indicators.",
    states: ["default", "disabled", "complete"],
    properties: [
      responsiveNumberProp("mobileTarget", "Mobile target", "--stepper-mobile-target", 44),
      numberProp("size", "Control size", "dimensions", "--stepper-size", 36, 28, 64),
    ],
  },
  {
    id: "commandPalette",
    label: "Command palette",
    category: "navigation",
    description: "⌘K palette for navigation and actions.",
    states: ["closed", "open", "searching", "empty"],
    properties: [
      responsiveChoiceProp("mobileWidth", "Mobile width", "--command-palette-mobile-width", "calc(100vw - 1rem)", [
        { value: "calc(100vw - 1rem)", label: "With inset" },
        { value: "100vw", label: "Full width" },
      ]),
      choiceProp("radius", "Radius", "borders", { cssVar: "--command-palette-radius" }, "var(--radius-lg)", [
        { value: "var(--radius-md)", label: "Medium" },
        { value: "var(--radius-lg)", label: "Large" },
      ]),
    ],
  },
  {
    id: "appShell",
    label: "App shell",
    category: "navigation",
    description: "Sidebar, top bar and mobile tab bar shared by every route.",
    states: ["expanded", "collapsed", "mobile"],
    properties: [
      colorProp("sidebarBackground", "Sidebar background", "--sv-sidebar-bg", "#ffffff", SKYVIEW_TOKENS.color.neutral[900]),
      colorProp("sidebarForeground", "Sidebar text", "--sv-sidebar-fg", SKYVIEW_TOKENS.color.neutral[950], SKYVIEW_TOKENS.color.neutral[50]),
      colorProp("activeBackground", "Active nav background", "--sv-nav-active-bg", SKYVIEW_TOKENS.color.teal[50], SKYVIEW_TOKENS.color.teal[950], "interaction"),
      colorProp("activeForeground", "Active nav text", "--sv-nav-active-fg", SKYVIEW_TOKENS.color.teal[600], SKYVIEW_TOKENS.color.teal[300], "interaction"),
      colorProp("topbarBackground", "Top bar background", "--sv-topbar-bg", "#ffffff", SKYVIEW_TOKENS.color.neutral[900]),
      colorProp("chromeBackground", "Shell chrome background", "--sidebar-chrome-bg", "#0b0b0f", SKYVIEW_TOKENS.color.neutral[950]),
      colorProp("chromeForeground", "Shell chrome text", "--sidebar-chrome-fg", "#f8fafc", SKYVIEW_TOKENS.color.neutral[50]),
      colorProp("chromeAccent", "Shell chrome accent", "--sidebar-chrome-accent", "#0e7c86", SKYVIEW_TOKENS.color.teal[300]),
      numberProp("topbarHeight", "Top bar height", "dimensions", "--sv-topbar-height", 56, 44, 80),
      responsiveNumberProp("mobileNavHeight", "Mobile tab height", "--sv-mobile-nav-height", 56),
      choiceProp("radius", "Surface radius", "borders", { cssVar: "--sv-radius" }, "var(--radius-lg)", [
        { value: "var(--radius-md)", label: "Medium" },
        { value: "var(--radius-lg)", label: "Large" },
      ]),
    ],
  },
  {
    id: "bentoCard",
    label: "Bento card",
    category: "data",
    description: "Dashboard bento surface used by every overview card.",
    states: ["default", "hero", "loading", "error"],
    properties: [
      colorProp("background", "Background", "--sv-bento-bg", "#ffffff", SKYVIEW_TOKENS.color.neutral[900]),
      colorProp("border", "Border color", "--sv-bento-border", SKYVIEW_TOKENS.color.neutral[200], SKYVIEW_TOKENS.color.neutral[800], "borders"),
      choiceProp("radius", "Radius", "borders", { cssVar: "--sv-bento-radius" }, "var(--radius-lg)", [
        { value: "var(--radius-md)", label: "Medium" },
        { value: "var(--radius-lg)", label: "Large" },
      ]),
      numberProp("gap", "Grid gap", "spacing", "--sv-bento-gap", 16, 8, 32),
    ],
  },
  {
    id: "posSurface",
    label: "POS surface",
    category: "actions",
    description: "Terminal chrome, product floor and sticky order panel.",
    states: ["default", "touch", "offline"],
    properties: [
      colorProp("headerBackground", "Header background", "--pos-header-bg", SKYVIEW_TOKENS.color.teal[950], SKYVIEW_TOKENS.color.neutral[950]),
      colorProp("headerForeground", "Header text", "--pos-header-fg", SKYVIEW_TOKENS.color.teal[50], SKYVIEW_TOKENS.color.neutral[50]),
      numberProp("cartWidth", "Order panel width", "dimensions", "--pos-cart-width", 320, 280, 440),
      numberProp("cartWidthWide", "Wide order panel", "dimensions", "--pos-cart-width-lg", 380, 320, 480),
      numberProp("gap", "Pane gap", "spacing", "--pos-grid-gap", 12, 4, 24),
      choiceProp("radius", "Surface radius", "borders", { cssVar: "--pos-radius" }, "var(--radius-lg)", [
        { value: "var(--radius-md)", label: "Medium" },
        { value: "var(--radius-lg)", label: "Large" },
      ]),
    ],
  },
  {
    id: "deckSurface",
    label: "Deck surface",
    category: "data",
    description: "Panels, ledger tables and metrics shared by the administration pages.",
    states: ["default", "flush", "loading", "empty"],
    properties: [
      colorProp("panelBackground", "Panel background", "--deck-panel-bg", "#ffffff", SKYVIEW_TOKENS.color.neutral[900]),
      colorProp("panelBorder", "Panel border", "--deck-panel-border", SKYVIEW_TOKENS.color.neutral[200], SKYVIEW_TOKENS.color.neutral[800], "borders"),
      choiceProp("panelRadius", "Panel radius", "borders", { cssVar: "--deck-panel-radius" }, "var(--radius-md)", [
        { value: "var(--radius-sm)", label: "Small" },
        { value: "var(--radius-md)", label: "Medium" },
        { value: "var(--radius-lg)", label: "Large" },
      ]),
      colorProp("tableHeader", "Table header", "--deck-table-header-bg", SKYVIEW_TOKENS.color.neutral[100], SKYVIEW_TOKENS.color.neutral[800]),
      colorProp("tableBorder", "Table border", "--deck-table-border", SKYVIEW_TOKENS.color.neutral[200], SKYVIEW_TOKENS.color.neutral[800], "borders"),
      numberProp("titleSize", "Title size", "typography", "--deck-title-size", 24, 16, 40),
      colorProp("eyebrow", "Eyebrow colour", "--deck-eyebrow-color", SKYVIEW_TOKENS.color.teal[600], SKYVIEW_TOKENS.color.teal[300]),
      numberProp("metricSize", "Metric size", "typography", "--deck-metric-size", 28, 20, 48),
    ],
  },
] as const satisfies readonly ComponentDefinition[];

export type ComponentId = (typeof COMPONENTS)[number]["id"];

export const COMPONENT_IDS: ComponentId[] = COMPONENTS.map((component) => component.id);

export const COMPONENT_BY_ID = Object.fromEntries(
  COMPONENTS.map((component) => [component.id, component])
) as unknown as Record<ComponentId, ComponentDefinition>;

export const PROPERTY_SECTIONS: Array<{
  id: ComponentPropertySection;
  label: string;
}> = [
  { id: "appearance", label: "Appearance" },
  { id: "colors", label: "Colors" },
  { id: "dimensions", label: "Dimensions" },
  { id: "spacing", label: "Spacing" },
  { id: "typography", label: "Typography" },
  { id: "borders", label: "Borders" },
  { id: "shadows", label: "Shadows" },
  { id: "interaction", label: "Interaction states" },
  { id: "responsive", label: "Responsive" },
  { id: "advanced", label: "Advanced" },
];

/** Components requested by the product checklist that are not shared web exports. */
export const MISSING_COMPONENTS: Array<{ name: string; status: string }> = [
  { name: "Standalone Toast export", status: "Provided by ToastProvider/useToast" },
  { name: "Notification center", status: "App feature, not a shared primitive" },
  { name: "Date picker / Calendar", status: "Not implemented in shared web UI" },
  { name: "Hover card", status: "Not implemented in shared web UI" },
  { name: "Context menu", status: "Not implemented in shared web UI" },
  { name: "Carousel", status: "Not implemented in shared web UI" },
  { name: "Success/warning Button variants", status: "Not implemented in shared web UI; use Toast or Badge tones" },
  { name: "Snackbar", status: "Use Toast" },
  { name: "Web Chip / Menu / Slider / Rating / Tree / Collapsible", status: "Not implemented as shared web exports" },
];

export function emptyComponentOverrides(): ComponentOverrideMap {
  return {};
}

const CSS_VAR_PROPERTY = new Map<string, ComponentPropertyDefinition>();
COMPONENTS.forEach((component) => {
  component.properties.forEach((property) => {
    if (property.cssVar && !CSS_VAR_PROPERTY.has(property.cssVar)) {
      CSS_VAR_PROPERTY.set(property.cssVar, property);
    }
  });
});

/** Base expression for one component variable, used to isolate preview modes. */
export function componentVariableFallback(cssVar: string, value: ComponentThemeValue): string {
  const property = CSS_VAR_PROPERTY.get(cssVar);
  if (COMPONENT_VARIABLE_FALLBACKS[cssVar]) return COMPONENT_VARIABLE_FALLBACKS[cssVar];
  if (property) return formatPropertyValue(property, value);
  if (typeof value === "boolean") return value ? "1" : "0";
  return String(value);
}

/** Every component data attribute with a mode-appropriate effective value. */
export function collectResolvedComponentAttributes(
  overrides: ComponentOverrideMap,
  mode: StudioMode
): Record<string, string> {
  const attributes: Record<string, string> = {};
  COMPONENTS.forEach((component) => {
    component.properties.forEach((property) => {
      if (!property.attribute) return;
      const override = overrides[component.id]?.[mode]?.[property.key];
      const value = override ?? property.defaultValue;
      if (typeof value === "string") attributes[property.attribute] = value;
    });
  });
  return attributes;
}

/** Every component variable with a mode-appropriate effective value. */
export function collectResolvedComponentVariables(
  overrides: ComponentOverrideMap,
  mode: StudioMode
): Record<string, string> {
  const variables: Record<string, string> = {};
  COMPONENTS.forEach((component) => {
    component.properties.forEach((property) => {
      if (!property.cssVar) return;
      const override = overrides[component.id]?.[mode]?.[property.key];
      if (override !== undefined) {
        variables[property.cssVar] = formatPropertyValue(property, override);
        return;
      }
      const fallbackValue =
        mode === "dark" && property.darkFallback !== undefined
          ? property.darkFallback
          : property.defaultValue;
      variables[property.cssVar] = componentVariableFallback(property.cssVar, fallbackValue);
    });
  });
  return variables;
}

export function getComponentDefinition(id: ComponentId): ComponentDefinition {
  return COMPONENT_BY_ID[id];
}

export function getPropertyDefinition(
  componentId: ComponentId,
  key: string
): ComponentPropertyDefinition | undefined {
  return COMPONENT_BY_ID[componentId].properties.find((property) => property.key === key);
}

export function formatPropertyValue(
  property: ComponentPropertyDefinition,
  value: ComponentThemeValue
): string {
  if (property.toCss) return property.toCss(value);
  if (typeof value === "boolean") return value ? "1" : "0";
  if (typeof value === "number") return `${value}${property.unit ?? ""}`;
  return value;
}

/** cssVar names owned by one registry component, used for isolation checks. */
export function componentCssVars(componentId: ComponentId): string[] {
  return COMPONENT_BY_ID[componentId].properties
    .map((property) => property.cssVar)
    .filter((value): value is string => Boolean(value));
}

/**
 * `COMPONENT_CATEGORIES` above is the single component taxonomy used by the
 * Studio. A former parallel `THEME_COMPONENT_GROUPS` taxonomy only existed for
 * a test and disagreed with the registry about where badge/card/tabs belong,
 * so it was removed. Use `COMPONENT_CATEGORIES` / `componentCssVars` instead.
 */
