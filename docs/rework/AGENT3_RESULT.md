# Agent 3 result — Theme Designer consolidation, control fixes, theme-driven previews and scoped persistence UI

Root: `restaurant-pos/`. Date: 2026-11-23. Worktree: `C:\Users\Admin\.local\share\opencode\worktree\9409df\stellar-orchid\restaurant-pos`.

One theme engine was preserved throughout: `themeBuilderStore.ts` + `componentRegistry.ts`. No second engine, no duplicate API, no new theme state, no CSS ownership changes, no token renames.

## 1. Files changed

| File | Change |
| --- | --- |
| `apps/web/src/components/settings/ThemeDesignerStudio.tsx` | Full rework: 11 design categories, global control sections, scoped persistence action bar, removed preset `Select`, fixed Tabs alignment control, explicit labels, responsive grid/preview breakpoints, preview width capping, preview-only runtime-alias shim (`getPreviewRuntimeAliases`). |
| `apps/web/src/components/settings/ThemeBuilderResponsivePreview.tsx` | Now reads `useThemeBuilderStore` config; light/dark toggle; `getThemePreviewAttributes` + `getThemePreviewVariables` + aliases + `data-theme` on the preview; device widths aligned to Studio (`100% / 768 / 390`); replaced `min-h-[var(--layout-search-results-max-height)]` with a fixed `min-h-[320px]`. |
| `apps/web/src/components/settings/themeBuilderLabels.ts` | No code change needed; existing helpers/`PALETTE_SWATCHES` are now consumed by the Designer (swatches were previously an unused export). |
| `apps/web/src/lib/theme/componentRegistry.ts` | Tabs `alignment` now uses `attribute: "data-align"` (dead `--tabs-alignment` removed from the definition); Tabs `radius` relabelled **Rail radius** and kept at 999px pill; added **Pill radius** → `--tabs-tab-radius` (999px) so the real indicator/tab surface is controllable; removed the dead `THEME_COMPONENT_GROUPS` taxonomy and its helpers. |
| `apps/web/tests/theme/themeTokenGroups.test.ts` | Rewritten to use `COMPONENT_CATEGORIES` / `componentCssVars` instead of the removed taxonomy; dead-token assertion corrected. |
| `apps/web/tests/settings/themeComponentTokens.test.ts` | Added a Tabs registry test (attribute target, 999px rail/pill, no `--tabs-alignment` emission). |
| `apps/web/tests/settings/themeWorkspaces.test.tsx` | Added tests for all 11 categories, the scoped action bar, and the theme-driven responsive preview. |
| `packages/shared/src/locales/en.json`, `ta.json` | Added **only** theme-designer keys under `themeBuilder.labels`: `category.*`, `categoryHint.*`, `scope.*`, `globalField.*` (84 field labels), `studio.categoriesLabel`, `studio.colorSwatches`. No navigation/business keys changed. |
| `qa/alignment/after/agent3/*.png` | After screenshots (11 files). Did not touch `qa/alignment/before/**`. |

## 2. Exact fixes

### Designer is the single place for theme settings
- Added a category navigation with exactly the requested categories: **General appearance, Colors, Typography, Layout & spacing, Buttons, Inputs & forms, Cards, Tables, Navigation & sidebar, Dialogs & overlays, Component styling** (default).
- Added 84 global controls driven by the existing store actions only: `update` + `setThemeBuilderValue`, `setColor`, `setAppearance`, `applyRadiusScale`. Paths come from the existing `ThemeBuilderConfig` shape; no new state and no new persistence.
- Colors category edits light or dark palettes via a local mode toggle and `setColor(mode, key, value)`; quick swatches use the existing `PALETTE_SWATCHES`.
- Removed the duplicate preset `Select` from the Studio header (`ThemePresetLibrary` owns preset lifecycle). The component count badge remains.
- Per-component controls (`setComponentProperty` / `resetComponentProperty` / `resetComponent` / `copyComponentMode`) remain under **Component styling** with the three-panel explorer / dual preview / settings layout.

### Broken controls
- **Tabs alignment**: the registry property now declares `attribute: "data-align"` instead of writing `--tabs-alignment`. `ComponentPreview` reads the effective override through `getComponentPropertyValue(config, "tabs", mode, "alignment")` and passes it to the shared `<Tabs align={...}>`, which sets `data-align` on `.tabs` — the selector the design system actually consumes. Both light and dark previews react.
- **Tabs radius**: default stays 999px (capsule preserved). `radius` is now labelled **Rail radius** (`--tabs-radius`), and a new **Pill radius** property writes `--tabs-tab-radius`, the real selected-tab/indicator surface token. No `!important`, no dead settings.
- Dead `THEME_COMPONENT_GROUPS` removed after confirming production usage was zero (only one test imported it); test updated.

### Previews
- `ThemeBuilderResponsivePreview` now consumes the same `ThemeBuilderConfig` as the Studio; device widths changed from 960/768/390 to **100%/768/390** (documented alignment with the Studio).
- Added `getPreviewRuntimeAliases()` — a preview-only mirror of the runtime alias names that `applyThemeBuilder` writes on `<html>` (e.g. `--theme-table-header-bg`, `--theme-input-bg`). Without it, a dark preview inherited light table/input colours from the app's active mode. Verified: dark table header computed background changed from `rgb(241,245,249)` to `rgb(30,41,59)`.
- Studio preview surface now caps width with `maxWidth` instead of forcing 390px, so the mobile preview no longer forces horizontal overflow; inner content keeps its own `overflow-x-auto`.
- Studio 3-column grid activates at `lg` (was `xl`); paired light/dark previews at `xl` (was `2xl`).

### Measured UI defects
- Every input in the Designer is explicitly labelled (`<label htmlFor>`, `aria-label`, shared `Field label`, or shared `Select label`). Playwright audit of **all 11 categories** reported `[]` unlabeled inputs.
- Preview state controls (`device`, `editMode`, `globalColorMode`, component `state`, favorites, recent, expanded sections) all affect the UI; no no-op controls remain. Per the newer Agent 5 directive **"Never write localStorage directly"**, the earlier prototype UI-state key was removed; these settings are local-only (see Remaining issues).
- Consistent `min-h-9` control heights in the scope/category/action bars; reset buttons normalised to `h-8`/`h-9`.
- No horizontal document overflow at 320/375/430/768/1024/1366/1440/1920 (measured `scrollWidth === clientWidth` at every width).

## 3. Agent 5 integration (scoped persistence UI)

Implemented exactly against the published API; no store/backend file was edited.

- Scope selector (`Global / Module / Page / Component`) uses `Select`. **Page** options come from `ENTERPRISE_NAV_ITEMS.filter(surface === "existing")` (real catalog keys such as `posTerminal`, `orderManagement`); **Module** options from `ENTERPRISE_SECTIONS` ids; **Component** options from `COMPONENT_IDS` in the registry. Defaults: `global`, `posTerminal`, `overview`/first section, `button`.
- Every selection change calls `setThemeScope(selector)` immediately. The store scope is the single source of truth (no local draft), so all subsequent edits and saves target only that scope.
- Action bar calls `saveThemeScope()`, `reloadThemeScope()` and `resetThemeScope()` through the store; status comes from `themeConfigStatus` / `themeConfigMessage` with `Badge` states (`local/loading/server/saving/error`) and an `Alert tone="danger"` on failure; buttons show a `Spinner` while busy and disable the group.
- Component-studio calls (`setComponentProperty`, `resetComponentProperty`, `resetComponent`, `copyComponentMode`) need no selector argument — Agent 5's actions read `themeScope` internally. **No API gap to report.**
- No theme data is written to localStorage by this agent; all persistence goes through store actions.

### Live verification (headless Playwright, real app at http://127.0.0.1:3000, admin@pos.com / password123)
1. Login, open `/en/theme-designer`; all 11 categories and the Save/Reload/Reset action bar present; no page errors.
2. Scope → **Page → POS Terminal**; select **Tabs**, open Advanced, set **Alignment = Center**; click **Save to database**; status shows **Saved on server**.
3. Reload the page and re-login session: POS Terminal alignment is still **Center**.
4. Switch scope to **Page → Order Management**: alignment is **Start** (default — no leak).
5. Switch back to **POS Terminal**: **Center**; click **Reload** (server refetch): still **Center**.
6. Click **Reset scope** for POS Terminal: alignment returns to **Start**. Test data removed; other scopes untouched.

## 4. Commands and results

```
corepack yarn workspace @restaurant-pos/web typecheck     -> exit 0, no output
corepack yarn workspace @restaurant-pos/web lint          -> exit 0, no output
corepack yarn workspace @restaurant-pos/web exec vitest run \
  tests/theme/themeTokenGroups.test.ts \
  tests/settings/themeComponentTokens.test.ts \
  tests/settings/themeWorkspaces.test.tsx --silent
  -> 3 files passed, 26 tests passed
corepack yarn workspace @restaurant-pos/web test
  -> 66 files passed, 332 tests passed
```

Playwright verification (headless Chromium 1440×900 unless noted):
- Categories found: all 11 (`Colors`/`Typography` also match the settings accordion, which is expected).
- Unlabeled inputs per category: `[]` for all 11; whole `/theme-designer` page audit also reported `0` unlabeled `input`/`textarea`/`select` elements.
- Studio previews: light `--primary=#1d4ed8`, `--background=rgba(248,250,252,1)`; dark `--primary=#60a5fa`, `--background=rgba(15,23,42,1)`.
- Responsive preview mobile width measured 390px, `--primary=#60a5fa` in dark mode; no document overflow at any tested width.
- Page errors: `[]`.

## 5. Screenshot evidence

All under `qa/alignment/after/agent3/`:
- `320-theme-designer.png`, `375-...`, `430-...`, `768-...`, `1024-...`, `1366-...`, `1440-...`, `1920-...`
- `colors-category.png`, `typography-category.png`, `responsive-dark-mobile.png`, `scoped-persistence.png`

These are DOM-rendered captures used as evidence of layout/labels/scope; **no human visual approval is claimed** from DOM measurements alone.

## 6. Remaining issues / integration notes

1. **Production-wide Tabs alignment**: the attribute mechanism now drives the real shared `Tabs` in Studio previews, and `data-align` is emitted globally, but the shared `Tabs` component sets its own `data-align` from its `align` prop (default `center`) and the CSS selectors are `.tabs[data-align="..."]`. Making the saved global override affect every production Tabs instance requires a shared-UI change (passing the builder setting into `Tabs` or changing the selector scope), which is outside this agent's file ownership. No dead CSS variable remains.
2. **Preview UI state continuity**: selection/device/edit-mode/favorites are intentionally local-only because Agent 5 required no direct localStorage writes and the store has no action for UI state. This is a gap to the parent: either add a store-backed UI-state action (Agent 5) or accept local-only continuity. No controls were removed — all of them function during the session.
3. Defect-register rows for `/theme-designer` that point at `AppLayout`'s user-card overlap (`button.user-card__main.pr-9`) and truncated `span.min-w-0.flex-1.truncate`, plus the 1920 topbar `GAP_INCONSISTENT` rows, are owned by the navigation/layout agent and were not changed here.
4. `themeBuilderLabels.ts` needed no edits; it is listed in scope but its existing API was sufficient.

## 7. Summary to parent

Theme Designer is now the single settings surface with all 11 requested categories, real store-backed global controls, a Page/Component scope selector wired to Agent 5's persistence API, and verified DB persistence with page isolation. The dead Tabs alignment variable and the duplicate taxonomy are gone; the capsule pill is preserved and both rail and pill radii are real controls. The responsive preview is theme-driven, light/dark correct, and width-aligned with the Studio. All 64 Designer label defects are resolved (0 unlabeled inputs across every category), no width overflows, typecheck/lint clean, and 332 web tests pass. Two hand-offs remain: production-wide Tabs alignment needs a shared-UI change, and preview UI-state continuity needs a store action if desired.

---

## 8. Follow-up — production-wide Tabs alignment (closed)

### Files changed in this follow-up

| File | Change |
| --- | --- |
| `packages/ui/src/tabs.tsx` | Added an explicit-only root marker reader (`data-tabs-alignment`) with a hydration-safe `useEffect` + `MutationObserver`. Effective alignment is now `explicit prop ?? root override ?? "center"`. The `align` prop no longer has a default, so "no prop" is distinguishable from "explicit center". |
| `apps/web/src/lib/theme/componentRegistry.ts` | Added an **internal** tabs property `alignmentOverride` → `data-tabs-alignment` with `defaultValue: ""` and `internal: true`. `collectResolvedComponentAttributes` therefore emits an empty marker when nothing is saved and a real value only for an explicit user override. Added `internal?: boolean` to `ComponentPropertyDefinition`. No store/backend file was touched; no token name changed. |
| `apps/web/src/components/settings/ThemeDesignerStudio.tsx` | Hides `internal` registry properties from the settings UI. The Tabs preview now passes `align` **only** when that mode has a saved override; otherwise the real Tabs falls back to the global marker/center default, exactly like production. |
| `apps/web/tests/settings/themeComponentTokens.test.ts` | Added assertions for the explicit-only marker: registry shape, empty default, `data-align="start"` still painted by the store, and explicit override → root marker. |
| `apps/web/tests/settings/tabsAlignment.test.tsx` | **New.** 5 tests: explicit prop wins; global override applies to default Tabs; unsaved theme keeps center even with `data-align="start"` on `<html>`; runtime root changes are observed; Studio preview still passes its chosen alignment in both surfaces. |
| `qa/alignment/after/agent3/tabs-*.png` | 17 new screenshots (16 width×theme matrix + explicit-prop-on-orders). Prior screenshots untouched. |

`packages/ui/src/styles/tokens.css` was **not** changed: the existing `.tabs[data-align="start|center|end"] .tabs__list-container` selectors already consume the effective `data-align` that `Tabs` sets on its own root.

### Why the regression is avoided

`collectResolvedComponentAttributes()` still paints `data-align="start"` (registry default) on `<html>` for every theme. `Tabs` deliberately ignores that attribute and reads only `data-tabs-alignment`, whose default is `""`. An empty/invalid marker means "no saved override", so production stays at its own `center` default. An explicit user choice — including an explicit `"start"` — produces a valid marker and is applied.

### Measured before/after (real browser, headless Chromium)

Baseline (no saved override):
```
root data-tabs-alignment = ""      root data-align = "start"
studio previews: light center / dark center, justify=center, radius=999px
```
After a saved `end` override (painted by the real store runtime path):
```
root data-tabs-alignment = "end"
studio previews: light end / dark end, justify=flow-end, radius=999px
/en/orders Tabs (explicit align="start"): align=start, justify=flow-start  <-- explicit prop wins
```
After cleanup (`end` override removed):
```
root data-tabs-alignment = ""      studio previews center / center
```
Explicit `start` override probe:
```
root data-tabs-alignment = "start"   previews align=start, justify=flow-start
```
Width×theme matrix: 320/375/430/768/1024/1366/1440/1920 in both light and dark — every case reported `marker=end`, `previews end/end`, `justify=flow-end`, `radius=999px`, and `scrollWidth - clientWidth = 0`. No page errors.

### Commands and exact outputs

```
corepack yarn workspace @restaurant-pos/web typecheck            -> exit 0, no output
corepack yarn workspace @restaurant-pos/ui typecheck             -> exit 0, no output
corepack yarn workspace @restaurant-pos/web exec eslint \
  src/components/settings/ThemeDesignerStudio.tsx \
  src/components/settings/ThemeBuilderResponsivePreview.tsx \
  src/lib/theme/componentRegistry.ts \
  tests/settings/tabsAlignment.test.tsx \
  tests/settings/themeComponentTokens.test.ts                   -> exit 0, no output
corepack yarn workspace @restaurant-pos/web exec vitest run \
  tests/settings/tabsAlignment.test.tsx \
  tests/settings/themeComponentTokens.test.ts \
  tests/settings/themeWorkspaces.test.tsx \
  tests/theme/themeTokenGroups.test.ts --silent
  -> 4 files passed, 32 tests passed
corepack yarn workspace @restaurant-pos/web test
  -> 68 files passed, 344 tests passed
```

Whole-workspace `corepack yarn workspace @restaurant-pos/web lint` currently reports 2 errors in files owned by other agents (`apps/web/src/app/[locale]/login/page.tsx:59` `react-hooks/set-state-in-effect`, `apps/web/src/components/auth/useSessionGuard.ts:27` `react-hooks/purity`). I did not edit them; the focused lint over all files I changed is clean.

### Verification caveat

During this follow-up the web→backend proxy `GET /api/settings/theme-config?scope=global` returned **503** while `http://127.0.0.1:4000/health` was OK, so a fresh DB save could not be exercised here. The runtime paint path was instead verified end-to-end by seeding the existing `pos_theme_builder_v1` config cache in the browser and reloading: the real store hydrated it and `applyThemeBuilder`/`applyComponentOverrides` wrote the marker, which production and preview Tabs consumed. DB persistence itself was already verified in section 3 of this report. No human visual approval is claimed from DOM measurements or screenshots.

### Remaining issue from the original report

Only the local-only preview UI-state continuity item remains (needs a store action if desired). The production-wide Tabs alignment gap is closed.
