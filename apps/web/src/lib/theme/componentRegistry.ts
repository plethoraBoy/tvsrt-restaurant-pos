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
      colorProp("background", "Background", "--button-primary-bg", "#2563eb", "#60a5fa"),
      colorProp("textColor", "Text color", "--button-primary-text", "#ffffff", "#0f172a"),
      colorProp("borderColor", "Border color", "--button-primary-border", "#2563eb", "#60a5fa", "borders"),
      choiceProp("shadow", "Shadow", "shadows", { cssVar: "--button-primary-shadow" }, "none", SHADOW_OPTIONS, shadowCss),
      colorProp("hoverBackground", "Hover background", "--button-primary-hover-bg", "#1d4ed8", "#93c5fd", "interaction"),
      colorProp("focusRing", "Focus ring", "--button-primary-focus-ring", "#2563eb", "#60a5fa", "interaction"),
      colorProp("activeBackground", "Active background", "--button-primary-active-bg", "#1e40af", "#bfdbfe", "interaction"),
      colorProp("disabledBackground", "Disabled background", "--button-primary-disabled-bg", "#e2e8f0", "#334155", "interaction"),
      numberProp("iconGap", "Icon spacing", "spacing", "--button-icon-gap", 8, 0, 24),
      numberProp("loadingOpacity", "Loading opacity", "interaction", "--button-loading-opacity", 70, 30, 100, "%"),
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
      colorProp("divider", "Divider", "--button-group-divider", "#e2e8f0", "#334155", "borders"),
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
      colorProp("background", "Background", "--toggle-button-bg", "#f1f5f9", "#1e293b"),
      colorProp("selectedBackground", "Selected background", "--toggle-button-selected-bg", "#dbeafe", "#1e3a8a", "interaction"),
      colorProp("text", "Text color", "--toggle-button-text", "#334155", "#cbd5e1"),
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
      colorProp("background", "Background", "--input-background", "#ffffff", "#111827"),
      colorProp("text", "Text color", "--input-text", "#0f172a", "#f8fafc"),
      colorProp("placeholder", "Placeholder", "--input-placeholder", "#64748b"),
      colorProp("border", "Border", "--input-border", "#e2e8f0", "#334155", "borders"),
      colorProp("focusBorder", "Focus border", "--input-focus-border", "#2563eb", "#60a5fa", "interaction"),
      colorProp("errorBorder", "Error border", "--input-error-border", "#dc2626", "#fca5a5", "interaction"),
      colorProp("successBorder", "Success border", "--input-success-border", "#16a34a", "#86efac", "interaction"),
      numberProp("width", "Width", "dimensions", "--input-width", 100, 25, 100, "%"),
      numberProp("fontSize", "Font size", "typography", "--input-font-size", 14, 10, 20),
      colorProp("iconColor", "Icon color", "--input-icon-color", "#64748b", "#94a3b8"),
      colorProp("disabledBackground", "Disabled background", "--input-disabled-background", "#f1f5f9", "#1e293b", "interaction"),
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
      colorProp("background", "Background", "--select-background", "#ffffff", "#111827"),
      colorProp("text", "Text color", "--select-text", "#0f172a", "#f8fafc"),
      colorProp("border", "Border", "--select-border", "#e2e8f0", "#334155", "borders"),
      colorProp("menuBackground", "Menu background", "--select-menu-bg", "#ffffff", "#111827"),
      colorProp("menuText", "Menu text", "--select-menu-text", "#0f172a", "#f8fafc"),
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
      colorProp("background", "Background", "--textarea-background", "#ffffff", "#111827"),
      colorProp("text", "Text color", "--textarea-text", "#0f172a", "#f8fafc"),
      colorProp("border", "Border", "--textarea-border", "#e2e8f0", "#334155", "borders"),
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
      colorProp("background", "Background", "--checkbox-background", "#ffffff", "#111827"),
      colorProp("checkedBackground", "Checked background", "--checkbox-checked-bg", "#2563eb", "#60a5fa", "interaction"),
      colorProp("border", "Border", "--checkbox-border", "#94a3b8", "#64748b", "borders"),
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
      colorProp("track", "Track", "--switch-track", "#cbd5e1", "#475569"),
      colorProp("activeTrack", "Active track", "--switch-active-track", "#2563eb", "#60a5fa", "interaction"),
      colorProp("thumb", "Thumb", "--switch-thumb", "#ffffff", "#f8fafc"),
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
      colorProp("border", "Border", "--radio-border", "#94a3b8", "#64748b", "borders"),
      colorProp("selected", "Selected color", "--radio-selected", "#2563eb", "#60a5fa", "interaction"),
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
      colorProp("background", "Background", "--card-background", "#ffffff", "#111827"),
      colorProp("text", "Text color", "--card-text", "#0f172a", "#f8fafc"),
      colorProp("borderColor", "Border color", "--card-border", "#e2e8f0", "#334155", "borders"),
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
    ],
  },
  {
    id: "table",
    label: "Table",
    category: "data",
    description: "Shared Table and DataTable primitives.",
    states: ["default", "hoverRow", "selectedRow", "striped", "loading", "empty", "error"],
    properties: [
      colorProp("headerBackground", "Header color", "--table-header-bg", "#f8fafc", "#1e293b"),
      colorProp("headerText", "Header text", "--table-header-text", "#475569", "#cbd5e1"),
      colorProp("rowBackground", "Row background", "--table-row-bg", "#ffffff", "#111827"),
      colorProp("altRowBackground", "Striped row background", "--table-alt-row-bg", "#f8fafc", "#0f172a"),
      colorProp("hoverRow", "Hover row", "--table-row-hover", "#eff6ff", "#1e293b", "interaction"),
      colorProp("selectedRow", "Selected row", "--table-selected-row", "#dbeafe", "#1e3a8a", "interaction"),
      colorProp("borderColor", "Border color", "--table-border", "#e2e8f0", "#334155", "borders"),
      numberProp("cellPadding", "Cell padding", "spacing", "--table-cell-padding", 12, 4, 28),
      numberProp("radius", "Radius", "borders", "--table-radius", 10, 0, 24),
      numberProp("headerHeight", "Header height", "dimensions", "--table-header-height", 36, 28, 64),
      numberProp("rowHeight", "Row height", "dimensions", "--table-row-height", 44, 32, 80),
      numberProp("headerFontSize", "Header font size", "typography", "--table-text-size", 12, 9, 18),
      colorProp("success", "Success status", "--table-status-success", "#16a34a", "#86efac"),
      colorProp("warning", "Warning status", "--table-status-warning", "#d97706", "#fcd34d"),
      colorProp("danger", "Danger status", "--table-status-danger", "#dc2626", "#fca5a5"),
      colorProp("info", "Info status", "--table-status-info", "#2563eb", "#93c5fd"),
    ],
  },
  {
    id: "badge",
    label: "Badge",
    category: "data",
    description: "Shared Badge and Tag components.",
    states: ["neutral", "success", "warning", "danger", "info", "outline"],
    properties: [
      colorProp("background", "Background", "--badge-background", "#f1f5f9", "#1e293b"),
      colorProp("text", "Text color", "--badge-text", "#475569", "#cbd5e1"),
      colorProp("border", "Border color", "--badge-border", "#e2e8f0", "#334155", "borders"),
      colorProp("success", "Success color", "--badge-success", "#16a34a", "#86efac"),
      colorProp("warning", "Warning color", "--badge-warning", "#d97706", "#fcd34d"),
      colorProp("danger", "Danger color", "--badge-danger", "#dc2626", "#fca5a5"),
      colorProp("info", "Info color", "--badge-info", "#2563eb", "#93c5fd"),
      numberProp("radius", "Radius", "borders", "--badge-radius", 999, 0, 999),
      numberProp("paddingX", "Horizontal padding", "spacing", "--badge-padding-x", 8, 2, 20),
      numberProp("paddingY", "Vertical padding", "spacing", "--badge-padding-y", 2, 0, 12),
      numberProp("fontSize", "Font size", "typography", "--badge-font-size", 12, 9, 18),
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
      colorProp("background", "Background", "--avatar-background", "#dbeafe", "#1e3a8a"),
      colorProp("text", "Text color", "--avatar-text", "#1d4ed8", "#bfdbfe"),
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
      colorProp("background", "Background", "--pagination-background", "#ffffff", "#111827"),
      colorProp("text", "Text color", "--pagination-text", "#475569", "#cbd5e1"),
      colorProp("activeBackground", "Active background", "--pagination-active-bg", "#2563eb", "#60a5fa", "interaction"),
      colorProp("activeText", "Active text", "--pagination-active-text", "#ffffff", "#0f172a", "interaction"),
      colorProp("border", "Border color", "--pagination-border", "#e2e8f0", "#334155", "borders"),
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
      colorProp("track", "Track", "--progress-track", "#e2e8f0", "#334155"),
      colorProp("fill", "Fill", "--progress-fill", "#2563eb", "#60a5fa"),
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
      colorProp("background", "Background", "--alert-background", "#eff6ff", "#1e3a8a"),
      colorProp("text", "Text color", "--alert-text", "#1e3a8a", "#bfdbfe"),
      colorProp("border", "Border color", "--alert-border", "#bfdbfe", "#1d4ed8", "borders"),
      colorProp("icon", "Icon color", "--alert-icon", "#2563eb", "#93c5fd"),
    ],
  },
  {
    id: "toast",
    label: "Toast",
    category: "feedback",
    description: "Shared toast notifications triggered by the application.",
    states: ["success", "error", "warning", "info", "action", "progress"],
    properties: [
      colorProp("successBackground", "Success background", "--toast-success-bg", "#ecfdf5", "#052e2b"),
      colorProp("successText", "Success text", "--toast-success-text", "#047857", "#6ee7b7"),
      colorProp("successIcon", "Success icon", "--toast-success-icon", "#059669", "#6ee7b7"),
      colorProp("errorBackground", "Error background", "--toast-error-bg", "#fef2f2", "#450a0a"),
      colorProp("errorText", "Error text", "--toast-error-text", "#b91c1c", "#fca5a5"),
      colorProp("errorIcon", "Error icon", "--toast-error-icon", "#dc2626", "#fca5a5"),
      colorProp("warningBackground", "Warning background", "--toast-warning-bg", "#fffbeb", "#451a03"),
      colorProp("warningText", "Warning text", "--toast-warning-text", "#b45309", "#fcd34d"),
      colorProp("warningIcon", "Warning icon", "--toast-warning-icon", "#d97706", "#fcd34d"),
      colorProp("infoBackground", "Information background", "--toast-info-bg", "#eff6ff", "#172554"),
      colorProp("infoText", "Information text", "--toast-info-text", "#1d4ed8", "#93c5fd"),
      colorProp("infoIcon", "Information icon", "--toast-info-icon", "#2563eb", "#93c5fd"),
      colorProp("border", "Border color", "--toast-border", "#e2e8f0", "#334155", "borders"),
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
      colorProp("base", "Base color", "--skeleton-base", "#e2e8f0", "#334155"),
      colorProp("highlight", "Highlight", "--skeleton-highlight", "#f8fafc", "#475569"),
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
      colorProp("color", "Color", "--spinner-color", "#2563eb", "#60a5fa"),
    ],
  },
  {
    id: "modal",
    label: "Modal",
    category: "overlays",
    description: "Shared Dialog and Modal surfaces.",
    states: ["default", "confirmation", "loading", "error", "fullscreen", "destructive"],
    properties: [
      colorProp("background", "Background", "--modal-background", "#ffffff", "#111827"),
      colorProp("text", "Text color", "--modal-text", "#0f172a", "#f8fafc"),
      colorProp("headerBackground", "Header background", "--modal-header-background", "transparent", "transparent"),
      colorProp("footerBackground", "Footer background", "--modal-footer-background", "transparent", "transparent"),
      colorProp("borderColor", "Border color", "--modal-border", "#e2e8f0", "#334155", "borders"),
      numberProp("borderWidth", "Border width", "borders", "--modal-border-width", 1, 0, 4),
      numberProp("radius", "Radius", "borders", "--modal-radius", 16, 0, 32),
      numberProp("width", "Width", "dimensions", "--modal-width", 512, 320, 960),
      numberProp("maxWidth", "Maximum width", "dimensions", "--modal-max-width", 96, 60, 100, "%"),
      numberProp("padding", "Padding", "spacing", "--modal-padding", 24, 12, 48),
      choiceProp("shadow", "Shadow", "shadows", { cssVar: "--modal-shadow" }, "lg", SHADOW_OPTIONS, shadowCss),
      colorProp("backdrop", "Backdrop", "--modal-backdrop", "#0f172a", "#020617"),
      numberProp("backdropOpacity", "Backdrop opacity", "appearance", "--modal-backdrop-opacity", 58, 0, 100, "%"),
      choiceProp("animation", "Animation", "advanced", { cssVar: "--modal-animation" }, "fade", ANIMATION_OPTIONS, animationCss),
      numberProp("animationMs", "Animation speed", "advanced", "--modal-animation-ms", 220, 0, 800, "ms"),
    ],
  },
  {
    id: "dropdown",
    label: "Dropdown",
    category: "overlays",
    description: "Shared Dropdown and Popover menus.",
    states: ["closed", "open", "selected", "disabled"],
    properties: [
      colorProp("background", "Background", "--dropdown-background", "#ffffff", "#111827"),
      colorProp("text", "Text color", "--dropdown-text", "#0f172a", "#f8fafc"),
      colorProp("border", "Border color", "--dropdown-border", "#e2e8f0", "#334155", "borders"),
      numberProp("radius", "Radius", "borders", "--dropdown-radius", 12, 0, 24),
      numberProp("itemHeight", "Item height", "dimensions", "--dropdown-item-height", 36, 28, 56),
      colorProp("hoverBackground", "Hover background", "--dropdown-hover-bg", "#f1f5f9", "#1e293b", "interaction"),
    ],
  },
  {
    id: "tooltip",
    label: "Tooltip",
    category: "overlays",
    description: "Shared Tooltip component.",
    states: ["hidden", "visible"],
    properties: [
      colorProp("background", "Background", "--tooltip-background", "#0f172a", "#e2e8f0"),
      colorProp("text", "Text color", "--tooltip-text", "#f8fafc", "#0f172a"),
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
      colorProp("background", "Background", "--drawer-background", "#ffffff", "#111827"),
      colorProp("text", "Text color", "--drawer-text", "#0f172a", "#f8fafc"),
      colorProp("border", "Border color", "--drawer-border", "#e2e8f0", "#334155", "borders"),
      numberProp("width", "Width", "dimensions", "--drawer-width", 420, 280, 720),
      numberProp("radius", "Radius", "borders", "--drawer-radius", 0, 0, 24),
    ],
  },
  {
    id: "tabs",
    label: "Tabs",
    category: "navigation",
    description: "Shared Tabs component.",
    states: ["default", "active", "disabled", "loading"],
    properties: [
      colorProp("background", "Background", "--tabs-background", "#f1f5f9", "#1e293b"),
      colorProp("text", "Text color", "--tabs-text", "#475569", "#cbd5e1"),
      colorProp("activeBackground", "Active background", "--tabs-active-bg", "#ffffff", "#0f172a", "interaction"),
      colorProp("activeText", "Active text", "--tabs-active-text", "#1d4ed8", "#93c5fd", "interaction"),
      colorProp("border", "Border color", "--tabs-border", "#e2e8f0", "#334155", "borders"),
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
    ],
  },
  {
    id: "verticalTabs",
    label: "Vertical tabs",
    category: "navigation",
    description: "Dedicated vertical navigation list with a clean selected-row marker.",
    states: ["default", "active", "disabled", "loading"],
    properties: [
      colorProp("background", "Background", "--vertical-tabs-background", "#f1f5f9", "#1e293b"),
      colorProp("text", "Text color", "--vertical-tabs-text", "#475569", "#cbd5e1"),
      colorProp("activeBackground", "Active background", "--vertical-tabs-active-bg", "#ffffff", "#0f172a", "interaction"),
      colorProp("activeText", "Active text", "--vertical-tabs-active-text", "#1d4ed8", "#93c5fd", "interaction"),
      colorProp("border", "Border color", "--vertical-tabs-border", "#e2e8f0", "#334155", "borders"),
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
      colorProp("text", "Text color", "--breadcrumbs-text", "#64748b", "#94a3b8"),
      colorProp("current", "Current page", "--breadcrumbs-current", "#0f172a", "#f8fafc"),
      numberProp("fontSize", "Font size", "typography", "--breadcrumbs-font-size", 12, 10, 16),
      numberProp("gap", "Gap", "spacing", "--breadcrumbs-gap", 8, 2, 20),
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
  { id: "advanced", label: "Advanced" },
];

/** Components requested by the product checklist that are not shared web exports. */
export const MISSING_COMPONENTS: Array<{ name: string; status: string }> = [
  { name: "Standalone Toast export", status: "Provided by ToastProvider/useToast" },
  { name: "Notification center", status: "App feature, not a shared primitive" },
  { name: "Date picker / Calendar", status: "Not implemented in shared web UI" },
  { name: "Command palette", status: "App-level NavSearchDialog" },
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
