# THEME_AUDIT - Theme Designer vs Theme Builder (read-only, verified 2026-11-23)

Root: `C:\Users\Admin\.local\share\opencode\worktree\9409df\stellar-orchid\restaurant-pos`
All paths below are relative to that root. **V** = verified from source; **A** = assumption/inference (flagged inline).

There is ONE theme engine: `apps/web/src/store/themeBuilderStore.ts` + `apps/web/src/lib/theme/componentRegistry.ts`. Designer and Builder are two views over the same `ThemeBuilderConfig`; no second engine exists today, but there are duplicated controls, duplicated taxonomies and duplicated token-writing code paths.

---

## 1. Routes & files

- `apps/web/src/app/[locale]/(app)/theme-designer/page.tsx:11-30` (imports 3-9; render 23-27) - the only real theme route. Renders ThemeBuilder (:23), ThemeDesignerStudio (:24), ThemeBuilderResponsivePreview (:25), ThemePresetLibrary (:26), ThemeBuilderDrawer (:27).
- `apps/web/src/app/[locale]/(app)/theme-builder/page.tsx:3-10` - compatibility alias; redirects to `/theme-designer`.
- `apps/web/src/app/[locale]/layout.tsx:13-34, 41, 43-94, 116-134` - inline no-flash bootstrap (`themeScript` + `themeBuilderScript`), component override metadata, head injection.
- `apps/web/src/components/providers/Providers.tsx:7-8, 19-38` - hydrates both stores; applies `applyThemeBuilder(preview ?? config, resolvedMode)` on mode/config change and OS scheme change.
- `apps/web/src/components/layout/AppLayout.tsx:35-36, 49, 128-159, 660-688` - consumes `config.navigation` (:156-159) and `useThemeModeAuthority` (:128); mounts ThemeToggle/ThemeSwitcher.
- `apps/web/src/components/settings/ThemeBuilder.tsx:1-945` - global settings panel. `ThemeDesignerStudio.tsx:1-1072` - component studio (3-panel). `ThemeBuilderResponsivePreview.tsx:1-180` - static shell mock. `ThemePresetLibrary.tsx:1-433` - preset/saved-theme library, import/export, shared profile.
- `apps/web/src/components/settings/themeBuilderLabels.ts:1-25` - i18n label helpers + palette swatches (swatches exported but never imported; V).
- `apps/web/src/components/layout/ThemeBuilderDrawer.tsx:17, 20, 87` - drawer that renders a **second** ThemeBuilder.
- `apps/web/src/components/layout/ThemeSwitcher.tsx:1-39` and `ThemeToggle.tsx:1-30` - mode authority UI; use `useThemeModeAuthority`, not builder `appearance`.
- `apps/web/src/store/themeBuilderStore.ts:1-2384` - single theme engine. `apps/web/src/store/themeStore.ts:1-113` - single light/dark/system authority (localStorage key `theme`).
- `apps/web/src/lib/theme/componentRegistry.ts:1-931` - component token vocabulary. `themePresets.ts:1-194` - 7 built-in presets. `themeProfileApi.ts:1-99` - backend transport.
- `packages/configuration/src/index.ts:203-211` - `THEME_SCRIPT_FALLBACKS`. `packages/ui/src/styles/tokens.css:1-4, 362-383, 411-461, 928-1032` - design-system tokens incl. `--tabs-radius: 999px`.
- Backend: generic `themeProfiles` enterprise resource + schema (section 7); no dedicated model.
- Legacy/other apps: `frontend/src/store/themeStore.ts:1-10` (separate app, modes "modern"/"tamil-heritage"/...), `apps/mobile/src/providers/ThemeProvider.tsx`, `apps/mobile/src/lib/theme.ts` - not part of the web engine; concept-level duplicates only.

Tests: `apps/web/tests/theme/*.test.ts(x)` (5 files), `apps/web/tests/settings/themeWorkspaces.test.tsx`, `themeComponentTokens.test.ts`, `themeColor.test.ts`, `themeBuilder.test.tsx`, `packages/configuration/tests/configuration.test.ts`.

---

## 2. Theme Designer controls (`ThemeDesignerStudio.tsx`)

**Header (787-805):** component count badge; built-in preset `<Select>` that calls `applyPreset(value)` directly (796-803). This is a global-config mutation inside the component studio (overlap: section 8.2).

**Left "Component explorer" (808-937):** search input (811-818), Recent chips (821-838), Favorites chips + Heart toggles (840-857, 897-915), collapsible category list from `COMPONENT_CATEGORIES` (859-923), dashed "unavailable components" checklist from `MISSING_COMPONENTS` (925-936). Category icons: `CATEGORY_ICONS` 114-121. Selection is local React state (`selectedId`, `recentIds`, `favorites`) - **not persisted** (V: 725-732).

**Center preview (939-1002):** device switcher `desktop/tablet/mobile` (123-127, widths `100% / 768 / 390`; 946-959), per-component state `<Select>` (960-968), and two simultaneous previews (`light`/`dark`, 972-1001). Each preview div gets `getThemePreviewAttributes(config, mode)` + `data-theme` + `previewStyle(config, mode, width)` (132-142, 974-986). `ComponentPreview` (189-561) uses real shared `@restaurant-pos/ui` components for all 25 registry ids (imports 20-91) - **this matches production shared components** (V). Caveat: state visuals are approximations, not real pseudo-states - button hover/focus/active use inline `var(--button-primary-hover-bg)` / `--button-primary-focus-ring` / `--button-primary-active-bg` (212-227), input focus uses a `ring-2 ring-[var(--input-focus-border)]` class (274), table states use `bg-[var(--table-row-hover)]` / `--table-alt-row-bg` (392-399). Toast preview triggers real `useToast()` with duration/action/close/progress read from `editMode` (773-785).

**Right "Settings" (1004-1068):** reset-component button (1010-1018); edit-mode switch light/dark (1021-1032); "Copy to other mode" (1033-1041); `Accordion` of sections derived from `PROPERTY_SECTIONS` and `definition.properties` (757-762, 1043-1067). `PropertyControl` (613-712) renders color swatch/hex text (658-674), number range (675-690), boolean Switch (691-696), or select (697-709), plus override badge and per-property reset (635-656). Every change goes to `setComponentProperty(selectedId, key, editMode, value)` (1060) / `resetComponentProperty` (1061).

**Observed Designer issues (V unless noted):**
- No persistence for favorites/recent/expanded categories/device/selected component (725-736) - all reset on reload.
- Preview at 390px width inside a column that can be narrower leads to `overflow-x-auto` on the preview surface (984); the 3-column studio grid only activates at `xl` (807) and light/dark previews only sit side-by-side at `2xl` (972), so at 1024/768 the page is a long single column (QA screenshots exist under `qa/alignment/before/{320,375,430,768,1024,1366,1440,1920}/157-theme-designer.png`).
- Preset `<Select>` here and the preset cards in ThemePresetLibrary both call `applyPreset` (section 8.2).
- "Copy to other mode" always copies `editMode` to the opposite mode (1037); `copyComponentMode` replaces the entire target mode map (store 2194-2200).

---

## 3. Theme Builder responsibilities

`ThemeBuilder.tsx` is the **global token editor**, panel "General theme settings" (532-535):

- **General (556-714):** `themeName` (557-570), `appearance` (573-588 - reads/writes mode via `useThemeModeAuthority`/`setAppearance`, 441, 449-453), `density` (589-604), `typography.bodyFont` (607-623), font scale patches `typography.baseSize/bodySize/smallSize` (624-650), spacing scale patches four `layout.*` fields (651-679), animation speed (680-695), `layout.pageTransition` (698-713).
- **Colors (716-752):** `immediate` group for `GENERAL_COLOR_KEYS` (56-58), then 9 collapsible `COLOR_GROUPS` (60-97) covering all 75 `COLOR_KEYS`. Mode toggle light/dark at 541-552.
- **Typography (754-770):** headingFont, h1-h3, bodySize, smallSize, weight, headingWeight, lineHeight, letterSpacing, textTransform, heading/paragraph color keys, linkWeight, linkUnderline.
- **Spacing and layout (772-793):** pagePadding, pagePaddingLg, sectionGap, gridGap, componentGap, contentMaxWidth, transitionSpeed, sidebarPosition, sidebar.width, header.height/sticky/alignment, sectionStyle backgroundStyle/align/width/divider/shadow, backgroundTexture, scrollbarStyle, hoverAnimation.
- **Global design tokens (795-815):** `designTokens.radiusScale` (writes many global radii via `applyRadiusScale`), `borderStyle`, `focusOffset`, `anchorGutter`.
- **Accessibility (817-829):** autoContrast, warnOnFail, target, focusAccessibility, reducedMotion, "Fix all colors".
- **Navigation (831-855):** per-entry visible + label (`settings` forced visible/disabled at 839).
- **Custom sections (857-942):** add/remove/edit title, body, linkLabel, href, visible, showInNav - consumed by `CustomSections.tsx` and `AppLayout` via `config.sections/navigation`.

Writer helpers: `patch`/`patchMany`/`resetPaths` (455-499) use `setThemeBuilderValue`/`getThemeBuilderValue` path helpers (store 1888-1911). It never writes `config.components.*`.

`ThemePresetLibrary.tsx` owns theme **lifecycle**: shared profile load/save (136-170), preview bar (172-183), built-in presets (185-218), saved themes save/rename/duplicate/delete/favorite/default (220-320), import/export/reset (322-335), and the reset/delete/import dialogs (338-430).

`ThemeBuilderResponsivePreview.tsx` is **not theme-driven**: it imports only `useNavigationStore` (23, 39-42) and builds a hard-coded shell mock; it never reads `themeBuilderStore` (V). Its device widths are 960/768/390 (27-31), different from the Studio's 100%/768/390.

---

## 4. Store & persistence (`apps/web/src/store/themeBuilderStore.ts`)

**Keys & versions (V):**
- `THEME_BUILDER_STORAGE_KEY = "pos_theme_builder_v1"` :44 - active config (localStorage).
- `THEME_BUILDER_CONFIG_VERSION = 2` :45 - written into `config.version` :374, :581; imported configs with mismatched version rejected :1100; read of `version > 2` falls back to defaults :1306-1307.
- `THEME_BUILDER_LIBRARY_STORAGE_KEY = "pos_theme_builder_library_v1"` :46.
- `THEME_PROFILE_META_STORAGE_KEY = "pos_theme_profile_meta_v1"` :47 - stores `{id, updatedAt}` only :1344-1347.
- `THEME_BUNDLE_VERSION = 1`, `THEME_BUNDLE_APP = "skyview-theme-designer"` :1174-1175.
- Backend identity: `THEME_PROFILE_CODE = "theme-designer-workspace"`, `SCHEMA = "skyview-theme-profile"`, `VERSION = 1` (`themeProfileApi.ts:14-17`).
- Mode authority key `"theme"` lives in `themeStore.ts:10`, deliberately separate from builder config.

**Config shape:** `ThemeBuilderConfig` :373-404 - `version`, sparse `components: ComponentOverrideMap`, `themeName`, `appearance`, `density`, card/button/control scalars, `colors{light,dark}`, and 14 nested groups (buttons, cards, sectionStyle, sidebar, header, typography, inputs, tables, overlays, badges, icons, layout, accessibility, designTokens), plus `navigation[]` and `sections[]`. Defaults: `DEFAULT_THEME_BUILDER_CONFIG` :580-757; `DEFAULT_THEME_LIBRARY` :759-763.

**Persistence (localStorage):** `readConfig` :1300-1312, `readLibrary` :1314-1324, `writeConfig` :1326-1333, `writeLibrary` :1335-1342, `readProfileMeta` :1349-1364, `writeProfileMeta` :1366-1373 - all best-effort. `hydrate()` :2031-2045 reads library first; if no stored config uses `resolveStartupConfig(library)` :766-774 (starred preset/saved theme), then **overwrites `appearance` with the mode authority** :2041.

**Backend API calls (only two):** `fetchThemeProfile()` -> `GET /enterprise/resources/themeProfiles?search=theme-designer-workspace&pageSize=20` (`themeProfileApi.ts:70-79`); `saveThemeProfile()` -> `POST`/`PATCH /enterprise/resources/themeProfiles[/:id]` (:81-99). Store wrappers: `loadSharedProfile` :2046-2090, `saveSharedProfile` :2091-2125. Permissions: client guard `canManageThemeProfiles()` (`themeProfileApi.ts:60-67`, superadmin or `settings.manage`); backend descriptor also requires `settings.manage` (section 7).

**Sanitization:** `sanitizeByExample` :855-882, `sanitizeColors` :884-892, `sanitizeComponentProperties` :894-935, `sanitizeComponentOverrides` :937-951, `sanitizeNavigation` :953-980, `sanitizeSections` :982-1011, `sanitizeThemeBuilderConfig` :1013-1030, `matchesDefaultShape` :1036-1050, `isValidComponentOverrideValue` :1069-1089, strict `validateThemeBuilderImport` :1095-1141, `sanitizeSavedTheme` :1143-1155, `sanitizeLibrary` :1157-1172, `validateSavedThemeStrict` :1190-1206, `validateThemeLibraryStrict` :1209-1236, `createThemeBundle` :1239-1251, `validateThemeBundle` :1258-1298.

**Preview/commit flow:** `beginPreview` :2126-2130 sanitizes into `previewConfig`/`previewLibrary` (no mutation of `config` or storage); `endPreview` :2131; `commit` :1984-1998 sanitizes, **replaces `appearance` with `authorityMode()`** :1988, writes localStorage when `autoSave`, clears preview, pushes history (limit 60 at :1979); `commitWithAppearance` :2001-2010 delegates mode to `themeStore` before committing; `commitLibrary` :2012-2015.

**Update actions (exact):** `update` :2132, `reset` :2133-2150, `resetField` :2151-2155, `setComponentProperty` :2156-2162, `resetComponentProperty` :2163-2176, `resetComponent` :2177-2193, `copyComponentMode` :2194-2200, `applyPreset` :2201-2203, `setDefaultTheme` :2204-2210, `undo`/`redo` :2211-2234, `setAutoSave` :2235-2238, `persist` :2239-2242, `setAppearance` :2243-2248, `applyRadiusScale` :2249-2273, `setColor` :2274-2282 (auto-contrast via `BACKGROUND_COLOR_KEYS` :188-197), `fixContrast` :2283-2295, `saveTheme` :2296-2314, `applySavedTheme` :2315-2324, `duplicateTheme` :2325-2339, `renameTheme` :2340-2350, `deleteTheme` :2351-2358, `toggleFavorite` :2359-2367, `importConfig` :2368-2381, `exportConfig` :2382.

**Painting:** `consumedTokenAliases` :1442-1457, `getComponentPropertyValue` :1460-1469, `hasComponentOverride` :1471-1478, `collectComponentVariables` :1481-1495, `collectComponentAttributes` :1498-1512, `shadowTokens` :1526-1545, `clearComponentOverrides` :1548-1554, `applyComponentOverrides` :1557-1570, `getThemePreviewAttributes` :1573-1578, `getThemePreviewVariables` :1585-1637, `applyThemeBuilder` :1640-1880, `safeInternalHref` :1882-1886 (used by `CustomSections.tsx:6,10`).

---

## 5. Token injection / cascade

**Boot path (V):** `packages/configuration/src/index.ts:203-211` exports `THEME_SCRIPT_FALLBACKS` (light/dark palettes, invalidColor, contrastDark/Light, mediaOverlay). `layout.tsx:13` stringifies it; `layout.tsx:16-34` builds `componentOverrideMetadata` from `COMPONENTS` (only props with `cssVar` or `attribute`), with the explicit comment at :15: "Explicit component overrides only; registry defaults must not be written here." `themeScript` :41 sets `data-theme` + `colorScheme` from `localStorage.theme`. `themeBuilderScript` :43-94 reads `pos_theme_builder_v1` (:44), resolves mode (:46-48), and writes:
- about 70 `--theme-*` color keys (:63), global aliases `--background ... --subtle` (:66), sidebar/overlay/badge/table/input/toast/section tokens (:67-73), density (:74), fonts/type (:75-76), radii/spacing/shadows (:77-78), inputs/tables/overlays/badges/icons (:79-83), media (:84), motion/borders (:85);
- `data-*` attributes (:86), shadow scale (:87-88);
- component overrides only (:89-90) and toast/card attributes (:91-93).

Both scripts are concatenated and injected with `strategy="beforeInteractive"` (`layout.tsx:126-128`).

**Runtime path (V):** after hydration, `Providers.tsx:24-27` calls `applyThemeBuilder(preview ?? config, resolvedMode)`, which writes the same global tokens to `<html>.style` (`themeBuilderStore.ts:1643-1833`) plus component variables via `applyComponentOverrides` (:1848) and aliases/shadows (:1853-1879).

**Why `tokens.css --tabs-radius: 999px` is overridden by inline `--tabs-radius: 8px` on `<html>` (V, the key answer):**
1. `packages/ui/src/styles/tokens.css:371` declares `--tabs-radius: 999px` in the `:root, [data-theme="light"]` rule (`tokens.css:3-4`); `:372` declares `--tabs-tab-radius: 999px`. The real Tabs component consumes both (`tokens.css:950` rail, `:987` indicator, `:1009` tab, `:2103`).
2. The registry declares `numberProp("radius", "Radius", "borders", "--tabs-radius", 8, 0, 20)` - **default 8px, unit `px`** - at `componentRegistry.ts:717`.
3. `applyThemeBuilder` calls `applyComponentOverrides(root, config, builderTheme)` (`themeBuilderStore.ts:1848`). That calls `collectResolvedComponentVariables(source.components, mode)` (:1563), which in `componentRegistry.ts:813-834` iterates **all** registry properties and, when a property has no explicit override, uses `darkFallback` (dark mode) or `defaultValue` (:826-830) -> `componentVariableFallback` (:787-793) -> `formatPropertyValue` (:847-855) -> `"8" + "px"` = `"8px"`. The value is applied with `element.style.setProperty(name, value)` (:1564) on `document.documentElement`.
4. **CSS cascade:** an inline `style` declaration on `<html>` has higher priority than any author stylesheet rule (including `:root`) unless the stylesheet uses `!important`. `tokens.css:371` does not use `!important`, so the JS-written inline `--tabs-radius: 8px` wins and the design-system 999px capsule is lost.
5. The same happens in every Studio preview: `getThemePreviewVariables` spreads `collectResolvedComponentVariables(...)` at `themeBuilderStore.ts:1635` into each preview div's inline style (`ThemeDesignerStudio.tsx:985`).
6. Before hydration the boot script does **not** write registry defaults (by design, `layout.tsx:15`), so first paint uses 999px from tokens.css; after hydration the runtime writes 8px - a visible restyle/flash. (V from code; A that it is perceptible.)

**Additional cascade facts (V):** runtime also writes registry tabs token defaults to `<html>` that disagree with tokens.css: `--tabs-background:#f1f5f9` vs `var(--surface)` (tokens.css:363), `--tabs-text:#475569` vs `var(--muted)` (:364), `--tabs-active-bg:#ffffff` vs `var(--card)` (:365), `--tabs-active-text:#1d4ed8` vs `var(--foreground)` (:366), `--tabs-border:#e2e8f0` vs `var(--border)` (:369). `applyRadiusScale` / `applyThemeBuilder` also overwrite design-token radii `--radius-sm/md/lg/xl` with one px value (`themeBuilderStore.ts:1780-1786`, values from `RADIUS_SCALE_VALUES` :74-82) over tokens.css :58-61.

**Divergence between the two token writers (V):** `apps/web/tests/theme/themeTokenGroups.test.ts:104-117` asserts `applyThemeBuilder` intentionally does **not** emit `--theme-animation-intensity`, `--theme-dashboard-columns`, `--theme-icon-radius`, `--theme-section-width`, `--theme-surface-elevation`, `--theme-vertical-rhythm`; the boot script still writes them (`layout.tsx:74-85`). Conversely the boot script does not emit registry defaults, while `applyThemeBuilder` does. `data-appearance` / `data-builder-appearance` are written (`layout.tsx:86`, `themeBuilderStore.ts:1846` - the latter with literal `"delegated-to-theme-store"`) but not consumed by `tokens.css` or `apps/web` CSS (grep: no matches).

---

## 6. Registry gaps (`apps/web/src/lib/theme/componentRegistry.ts`)

Types/helpers: `StudioMode` :8, `ComponentThemeValue/Properties/ModeValues/OverrideMap` :10-13, `ComponentCategoryId` :15-21 (actions/forms/data/feedback/overlays/navigation), `ComponentPropertySection` :23-32 (appearance/colors/dimensions/spacing/typography/borders/shadows/interaction/advanced), `ComponentPropertyDefinition` :41-56, factories `numberProp/colorProp/choiceProp/booleanProp` :218-293, `COMPONENT_CATEGORIES` :295-306, `PROPERTY_SECTIONS` :744-757, `MISSING_COMPONENTS` :760-771, `emptyComponentOverrides` :773-775, `CSS_VAR_PROPERTY` map :777-784, `componentVariableFallback` :787-793, `collectResolvedComponentAttributes` :796-810, `collectResolvedComponentVariables` :813-834, `formatPropertyValue` :847-855, `componentCssVars` :858-862, `COMPONENT_VARIABLE_FALLBACKS` :99-216.

Notation below: `key -> cssVar|attribute = default[unit] (section)`, light default / dark fallback where different; all from :308-734.

- **button** (:310-332): `radius` -> `--button-primary-radius`=10px (borders); `height` -> `--button-height`=40px; `width` -> `--button-width`=0px; `paddingX` -> `--button-padding-x`=16px (spacing); `fontSize` -> `--button-font-size`=14px (typography); `background` -> `--button-primary-bg`=#2563eb/#60a5fa; `textColor` -> `--button-primary-text`=#ffffff/#0f172a; `borderColor` -> `--button-primary-border`=#2563eb/#60a5fa (borders); `shadow` -> `--button-primary-shadow`=none (shadows, `shadowCss` :86-87); `hoverBackground` -> `--button-primary-hover-bg`=#1d4ed8/#93c5fd; `focusRing` -> `--button-primary-focus-ring`=#2563eb/#60a5fa; `activeBackground` -> `--button-primary-active-bg`=#1e40af/#bfdbfe; `disabledBackground` -> `--button-primary-disabled-bg`=#e2e8f0/#334155 (interaction); `iconGap` -> `--button-icon-gap`=8px (spacing); `loadingOpacity` -> `--button-loading-opacity`=70% (interaction).
- **buttonGroup** (:334-344): `radius` -> `--button-group-radius`=10px (borders); `gap` -> `--button-group-gap`=4px (spacing); `divider` -> `--button-group-divider`=#e2e8f0/#334155 (borders).
- **toggleButton** (:346-357): `radius` -> `--toggle-button-radius`=8px (borders); `background` -> `--toggle-button-bg`=#f1f5f9/#1e293b; `selectedBackground` -> `--toggle-button-selected-bg`=#dbeafe/#1e3a8a (interaction); `text` -> `--toggle-button-text`=#334155/#cbd5e1.
- **input** (:359-380): `radius` -> `--input-radius`=10px; `height` -> `--input-height`=40px; `paddingX` -> `--input-padding`=12px; `background` -> `--input-background`=#ffffff/#111827; `text` -> `--input-text`=#0f172a/#f8fafc; `placeholder` -> `--input-placeholder`=#64748b; `border` -> `--input-border`=#e2e8f0/#334155; `focusBorder` -> `--input-focus-border`=#2563eb/#60a5fa; `errorBorder` -> `--input-error-border`=#dc2626/#fca5a5; `successBorder` -> `--input-success-border`=#16a34a/#86efac; `width` -> `--input-width`=100%; `fontSize` -> `--input-font-size`=14px; `iconColor` -> `--input-icon-color`=#64748b/#94a3b8; `disabledBackground` -> `--input-disabled-background`=#f1f5f9/#1e293b.
- **select** (:382-396): `radius` -> `--select-radius`=10px; `height` -> `--select-height`=40px; `background` -> `--select-background`; `text` -> `--select-text`; `border` -> `--select-border` (borders); `menuBackground` -> `--select-menu-bg`; `menuText` -> `--select-menu-text`.
- **textarea** (:398-410): `radius` -> `--textarea-radius`=10px; `minHeight` -> `--textarea-min-height`=96px; `background`/`text`/`border` -> `--textarea-*`.
- **checkbox** (:412-424): `size` -> `--checkbox-size`=16px; `radius` -> `--checkbox-radius`=4px (borders); `background` -> `--checkbox-background`; `checkedBackground` -> `--checkbox-checked-bg`=#2563eb/#60a5fa (interaction); `border` -> `--checkbox-border`.
- **switch** (:426-438): `width` -> `--switch-width`=36px; `height` -> `--switch-height`=20px; `track` -> `--switch-track`=#cbd5e1/#475569; `activeTrack` -> `--switch-active-track`=#2563eb/#60a5fa (interaction); `thumb` -> `--switch-thumb`=#ffffff/#f8fafc.
- **radio** (:440-450): `size` -> `--radio-size`=16px; `border` -> `--radio-border`; `selected` -> `--radio-selected`=#2563eb/#60a5fa (interaction).
- **card** (:452-477): `radius` -> `--card-radius`=14px; `padding` -> `--card-padding`=20px; `background` -> `--card-background`; `text` -> `--card-text`; `borderColor` -> `--card-border`; `borderWidth` -> `--card-border-width`=1px; `opacity` -> `--card-opacity`=100% (appearance); `shadow` -> `--card-shadow`=md (shadows); `headerBackground` -> `--card-header-background`=transparent; `footerBackground` -> `--card-footer-background`=transparent; `hoverEffect` -> **attribute** `data-card-hover-effect`=none (interaction); `titleSize` -> `--card-title-size`=16px; `descriptionSize` -> `--card-description-size`=14px.
- **table** (:479-502): `headerBackground` -> `--table-header-bg`=#f8fafc/#1e293b; `headerText` -> `--table-header-text`; `rowBackground` -> `--table-row-bg`; `altRowBackground` -> `--table-alt-row-bg`; `hoverRow` -> `--table-row-hover` (interaction); `selectedRow` -> `--table-selected-row` (interaction); `borderColor` -> `--table-border`; `cellPadding` -> `--table-cell-padding`=12px; `radius` -> `--table-radius`=10px; `headerHeight` -> `--table-header-height`=36px; `rowHeight` -> `--table-row-height`=44px; `headerFontSize` -> `--table-text-size`=12px; `success`/`warning`/`danger`/`info` -> `--table-status-*` (#16a34a/#86efac, #d97706/#fcd34d, #dc2626/#fca5a5, #2563eb/#93c5fd).
- **badge** (:504-522): `background` -> `--badge-background`; `text` -> `--badge-text`; `border` -> `--badge-border`; `success`/`warning`/`danger`/`info` -> `--badge-*`; `radius` -> `--badge-radius`=999px; `paddingX` -> `--badge-padding-x`=8px; `paddingY` -> `--badge-padding-y`=2px; `fontSize` -> `--badge-font-size`=12px.
- **avatar** (:524-535): `size` -> `--avatar-size`=36px; `radius` -> `--avatar-radius`=999px; `background` -> `--avatar-background`; `text` -> `--avatar-text`.
- **pagination** (:537-550): `radius` -> `--pagination-radius`=8px; `background` -> `--pagination-background`; `text` -> `--pagination-text`; `activeBackground` -> `--pagination-active-bg`; `activeText` -> `--pagination-active-text`; `border` -> `--pagination-border`.
- **progress** (:552-563): `radius` -> `--progress-radius`=999px; `height` -> `--progress-height`=8px; `track` -> `--progress-track`; `fill` -> `--progress-fill`.
- **alert** (:565-577): `radius` -> `--alert-radius`=10px; `background` -> `--alert-background`=#eff6ff/#1e3a8a; `text` -> `--alert-text`; `border` -> `--alert-border`; `icon` -> `--alert-icon`.
- **toast** (:579-614): 12 color props `--toast-{success,error,warning,info}-{bg,text,icon}`; `border` -> `--toast-border`; `radius` -> `--toast-radius`=12px; `shadow` -> `--toast-shadow`=md; `width` -> `--toast-width`=360px; `padding` -> `--toast-padding`=14px; `position` -> **attribute** `data-toast-position`=top-right (advanced); `animation` -> `--toast-animation`=slide (advanced, `animationCss` :89-93); `duration` -> `--toast-duration`=5000ms; `closeButton` -> `--toast-close-button`=true; `progress` -> `--toast-progress`=true; `action` -> `--toast-action-button`=true.
- **skeleton** (:616-626): `radius` -> `--skeleton-radius`=6px; `base` -> `--skeleton-base`; `highlight` -> `--skeleton-highlight`.
- **spinner** (:628-637): `size` -> `--spinner-size`=16px; `color` -> `--spinner-color`.
- **modal** (:639-661): `background` -> `--modal-background`; `text` -> `--modal-text`; `headerBackground`/`footerBackground` -> `--modal-*-background`=transparent; `borderColor` -> `--modal-border`; `borderWidth` -> `--modal-border-width`=1px; `radius` -> `--modal-radius`=16px; `width` -> `--modal-width`=512px; `maxWidth` -> `--modal-max-width`=96%; `padding` -> `--modal-padding`=24px; `shadow` -> `--modal-shadow`=lg; `backdrop` -> `--modal-backdrop`; `backdropOpacity` -> `--modal-backdrop-opacity`=58% (appearance); `animation` -> `--modal-animation`=fade; `animationMs` -> `--modal-animation-ms`=220ms (advanced).
- **dropdown** (:663-676): `background` -> `--dropdown-background`; `text` -> `--dropdown-text`; `border` -> `--dropdown-border`; `radius` -> `--dropdown-radius`=12px; `itemHeight` -> `--dropdown-item-height`=36px; `hoverBackground` -> `--dropdown-hover-bg` (interaction).
- **tooltip** (:678-690): `background` -> `--tooltip-background`; `text` -> `--tooltip-text`; `radius` -> `--tooltip-radius`=8px; `padding` -> `--tooltip-padding`=8px; `fontSize` -> `--tooltip-font-size`=12px.
- **drawer** (:692-704): `background` -> `--drawer-background`; `text` -> `--drawer-text`; `border` -> `--drawer-border`; `width` -> `--drawer-width`=420px; `radius` -> `--drawer-radius`=0px.
- **tabs** (:706-720): `background` -> `--tabs-background`=#f1f5f9/#1e293b; `text` -> `--tabs-text`=#475569/#cbd5e1; `activeBackground` -> `--tabs-active-bg`=#ffffff/#0f172a (interaction); `activeText` -> `--tabs-active-text`=#1d4ed8/#93c5fd (interaction); `border` -> `--tabs-border`=#e2e8f0/#334155 (borders); `radius` -> `--tabs-radius`=8px (borders); `alignment` -> `--tabs-alignment`="start" (advanced, `SELECT_ALIGN_OPTIONS` :80-84).
- **breadcrumbs** (:722-733): `text` -> `--breadcrumbs-text`; `current` -> `--breadcrumbs-current`; `fontSize` -> `--breadcrumbs-font-size`=12px; `gap` -> `--breadcrumbs-gap`=8px.

**Specific settings that do not affect real components / are wrong (V):**
- **Tabs `alignment` (`--tabs-alignment`, :718) is dead**: defined in `tokens.css:375` but never consumed; real alignment is driven by `[data-align="start|center|end"]` selectors (`tokens.css:955-965`). The control writes a CSS var, not the `data-align` attribute. No visual effect.
- **Tabs `radius` (:717) is only partially effective and conflicts with design**: it changes the outer rail (`tokens.css:950`, `:2103`) but the pill/indicator and tab radius are fixed by the unexposed `--tabs-tab-radius: 999px` (`tokens.css:372, :987, :1009`); the 8px default also overrides the 999px capsule (section 5). `applyRadiusScale` (`themeBuilderStore.ts:2249-2273`) never touches `--tabs-radius`.
- **All other tabs tokens (:712-716)** are real (`tokens.css:363-369`), but their registry defaults replace design-system `var()` references with hard-coded hex on `<html>` (section 5), so Studio/production look diverges from `tokens.css`.
- Two competing taxonomies: `COMPONENT_CATEGORIES` (:295-306, used by Studio) vs `THEME_COMPONENT_GROUPS` (:870-916) with `getComponentGroup`/`getGroupCssVariables` (:920-931) - the latter are referenced only by `apps/web/tests/theme/themeTokenGroups.test.ts:5-8, 33-41, 60`; no production consumer (V via grep). They disagree on grouping (e.g. badge/avatar are `data` in COMPONENTS but a separate `badges` group at :900-904; card is `data` vs its own `card` group at :871).
- `MISSING_COMPONENTS` (:760-771) is a display-only checklist; no controls are generated for it.

**How defaults are injected at runtime (V):** `componentVariableFallback` :787-793 first returns `COMPONENT_VARIABLE_FALLBACKS[cssVar]` (:99-216, `var(...)` chains) when present, else `formatPropertyValue(property, value)` :790; `collectResolvedComponentVariables` :813-834 chooses override > `darkFallback` (dark mode) > `defaultValue` (:821-831); `formatPropertyValue` :847-855 appends `unit` (px/%, default) or runs `toCss` (shadow/animation/boolean). Result is written to `<html>` by `applyThemeBuilder -> applyComponentOverrides` (`themeBuilderStore.ts:1848, 1563-1564`) and to each Studio preview by `getThemePreviewVariables` (:1635). The boot script deliberately does **not** inject them (`layout.tsx:15, 89-90`). Sanitization of overrides uses the same definitions (`themeBuilderStore.ts:894-951, 1069-1089`), so the registry is the single source of truth for types/ranges.

---

## 7. Backend / database reality

**What exists (V):**
- Generic enterprise resource descriptor `themeProfiles`: `backend/src/nest/enterprise/enterprise.registry.ts:5754-5794` - `label: "Theme Profiles"`, `section: systemAdministration`, `surface: resource`, `route: /enterprise/theme-profiles`, `permission: settings.manage`, fields `name`, `code`, `payload (json)`, `status` (:5761-5790).
- Generic CRUD at `backend/src/nest/enterprise/enterprise.controller.ts:38-85` (`GET/POST/PATCH/DELETE/POST restore /enterprise/resources/:key`); create validates with `enterpriseCreateSchemaFor(descriptor)` (:54); service persists payload JSON (`enterprise.service.ts:132-154, 180-197, 299-308`).
- Backend payload schema `themeProfilePayloadSchema`: `backend/src/nest/enterprise/enterprise.schemas.ts:46-62` = `{ version?: string, global?: Record<string,string>, components?: Record<string,Record<string,string>> }` with CSS-color validation; selected for `themeProfiles` at :100 and :124; `parseBody` uses Zod default object mode which **strips unknown keys** (`backend/src/nest/common/input-validation.ts:4-13`).
- Generic key/value model `Setting { id, key @unique, value String }` at `backend/prisma/schema.prisma:655-659` (mirrors in `database/schema.prisma:479`, `database/schema.postgres.prisma:620`, migration SQL `backend/prisma/migrations/20261120205845_init/migration.sql:472,509`). Used for unrelated claims (e.g. `backend/src/lib/stock.ts:39`).

**What is missing (V):**
- **No dedicated Theme/ThemeConfig Prisma model or migration** (searches across `backend/prisma` and `database/` found only TaxConfig, Setting, LoyaltyProgramConfig). No `branchId`, `pageId`, `moduleId`, or component scope for theme data.
- **No persistence model for inheritance** "component override > page > module > global > system default". Only (a) one global server blob keyed `theme-designer-workspace` and (b) per-browser localStorage config/library. There is no page-wise or component-specific server configuration, no resolution/merging layer, and no endpoint to query effective tokens for a page/component.
- **Verified contract mismatch (high severity):** frontend sends payload `{ schema: "skyview-theme-profile", version: 1 (number), config: ThemeBuilderConfig, library: ThemeLibrary }` (`apps/web/src/lib/theme/themeProfileApi.ts:81-95` and `themeBuilderStore.ts:2099-2108`), while backend expects `{ version?: string, global?, components? }` (`enterprise.schemas.ts:58-62`). Zod would strip `schema/config/library` and reject numeric `version` ("Expected string, received number"), so the real save should 400 or lose the config. Frontend tests mock the transport (`apps/web/tests/theme/themeProfiles.test.ts:74-81, 137-175`), so this is not covered. (V at code level; the HTTP result itself was not executed.)

---

## 8. Duplicates / defects (all V)

1. **ThemeBuilder mounted twice on `/theme-designer`**: directly at `theme-designer/page.tsx:23` and inside `ThemeBuilderDrawer` (page :27 -> `ThemeBuilderDrawer.tsx:17,87`). Duplicate controls, duplicate `hydrate()` effects (`ThemeBuilder.tsx:445-447`), duplicate DOM labels.
2. **Three global theme mutations**: Studio preset Select (`ThemeDesignerStudio.tsx:796-803`), Preset Library preset cards (`ThemePresetLibrary.tsx:191-217`), Builder `themeName`/`appearance` fields (`ThemeBuilder.tsx:557-588`). All call `applyPreset`/`setAppearance`/`patch` on the same config.
3. **Duplicate token-writing code**: boot script (`layout.tsx:43-94`) vs runtime (`themeBuilderStore.ts:1640-1880`) implement overlapping token maps and have diverged (dead vars in boot :74-85; registry defaults only at runtime).
4. **Dead taxonomy**: `THEME_COMPONENT_GROUPS` (+ helpers) used only by tests (section 6).
5. **Tabs controls broken/inconsistent**: dead `alignment`, partial `radius`, defaults overriding design tokens (sections 5-6).
6. **Responsive preview is not theme-driven**: `ThemeBuilderResponsivePreview.tsx` imports only `useNavigationStore` (:23, 39-42); no theme config read. Its light/dark/token preview therefore reflects neither Builder nor Studio changes. Uses a different device table (960/768/390 at :27-31) than Studio (100%/768/390).
7. **Starred default theme appearance ignored on hydration**: `resolveStartupConfig` (store :766-774) may return a preset with `appearance: "dark"` (e.g. `themePresets.ts:82` dark-enterprise), but `hydrate()` overwrites `appearance` with the authority preference (`themeBuilderStore.ts:2041`). Only `applyPreset`/`applySavedTheme` via `commitWithAppearance` (:2201-2203, :2315-2324) switch mode.
8. **Attribute drift**: `data-appearance` / `data-builder-appearance` written with inconsistent values (`layout.tsx:86` actual appearance vs `themeBuilderStore.ts:1846` literal `"delegated-to-theme-store"`); not consumed by CSS (grep: none).
9. **Fallback drift**: boot script's toast-position fallback is `"bottom-right"` (`layout.tsx:82,92`) while `DEFAULT_THEME_BUILDER_CONFIG.badges.toastPosition` is `"top-right"` (`themeBuilderStore.ts:704`) and registry toast default is `"top-right"` (`componentRegistry.ts:602`).
10. **Preview is not real interaction states** (button hover/focus/active, input focus, table striped/hover) as detailed in section 2.
11. **Preview state controls are local-only**: `stateByComponent`, `device`, `editMode`, `favorites`, `recentIds`, `expandedSections`, `presetId` (`ThemeDesignerStudio.tsx:725-736`) are not persisted or shared with the rest of the page.
12. **Layout/UX inconsistencies**: `details`-collapsed preset library (`ThemePresetLibrary.tsx:117`) among always-open panels; 3-column studio only at `xl` (:807), paired previews only at `2xl` (:972); 390px preview horizontally scrollable (:984); `ThemeBuilderResponsivePreview.tsx:81` uses a "search-results-max-height" token for `min-h-*`. (Code is V; visual severity A.)
13. **Test acknowledges "dead" tokens** (`themeTokenGroups.test.ts:104-117`), yet boot script still writes them (section 5) - a maintenance trap.
14. **Legacy theme concepts elsewhere**: `frontend/src/store/themeStore.ts:1-10` uses unrelated mode names and a separate `localStorage.theme`; separate mobile providers. Not wired to the web engine (V).

---

## 9. Suggested ownership boundaries (reporting what exists, not a new engine)

- **`themeStore.ts`** - sole owner of light/dark/system preference and `data-theme`/`colorScheme` (:62-68, :76-92). Both Builder (`setAppearance`, `ThemeSwitcher`, `ThemeToggle`) and boot script must keep delegating here; `config.appearance` is derived metadata (`themeBuilderStore.ts:1987-1988, 2243-2248`).
- **`themeBuilderStore.ts`** - sole engine: sanitization, defaults, history, localStorage keys, presets/library, import/export bundles, shared-profile transport and painting (`applyThemeBuilder`). Both UIs already write only through its actions; keep it that way.
- **`componentRegistry.ts`** - sole vocabulary for per-component, per-mode overrides (`components[id][mode][key]`) and their CSS var/attribute/default/range/section. The Studio writes only `setComponentProperty`/reset/copy actions; the Builder writes only non-`components` paths.
- **`ThemeBuilder.tsx`** - global tokens/scales/navigation/sections only (remove its duplicate instance; keep the global path controls).
- **`ThemeDesignerStudio.tsx`** - component-specific per-mode controls + dual light/dark real-component previews; its preset Select should be removed or routed through the library view; drop or persist local-only state if continuity is required.
- **`ThemePresetLibrary.tsx`** - named theme lifecycle + server profile + import/export/reset.
- **`layout.tsx` token bootstrap** - pre-hydration mirror only; must derive from the same registry/defaults to avoid the `--tabs-radius`-style divergence (currently it deliberately excludes defaults, `layout.tsx:15`).
- **Backend** - today: one global JSON blob per `theme-designer-workspace` in the generic enterprise resource. Missing for the requested inheritance: a scoped data model and resolution service for "component override > page > module > global > system default", plus fixing the frontend/backend payload contract (section 7).
