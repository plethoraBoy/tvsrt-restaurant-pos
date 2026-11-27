# Agent 4 result — Theme Builder / lifecycle rework

Date: 2026-11-23
Scope owner: Agent 4 (theme lifecycle UI). One theme engine only: `themeBuilderStore.ts` + `componentRegistry.ts` were NOT edited.

## Files changed

| File | Change |
| --- | --- |
| `apps/web/src/components/settings/ThemeBuilder.tsx` | Rewritten as a compact **theme lifecycle** panel (auto-save, undo/redo, persist, active-theme/dirty badges). All global config controls removed. |
| `apps/web/src/components/settings/ThemePresetLibrary.tsx` | Always-open panel; responsive preset cards/action bars; inline success/error feedback; all actions delegated to existing store actions. |
| `apps/web/src/components/layout/ThemeBuilderDrawer.tsx` | **Deleted** — it rendered the second `ThemeBuilder` instance. Only consumer was the theme-designer page. |
| `apps/web/src/app/[locale]/(app)/theme-designer/page.tsx` | Removed the duplicate `<ThemeBuilderDrawer />` mount; one `<ThemeBuilder />`, one `<ThemePresetLibrary />`. |
| `apps/web/src/app/[locale]/(app)/theme-builder/page.tsx` | Unchanged — compatibility redirect verified working. |
| `apps/web/tests/settings/themeBuilder.test.tsx` | Updated to assert lifecycle-only controls; removed global-control assertions. Import/export/mode-authority/token tests kept. |
| `apps/web/tests/settings/themeWorkspaces.test.tsx` | Updated page assertions (one lifecycle instance, no drawer, no global settings). Note: Agent 3 concurrently added two Studio/responsive-preview tests to this same file; they pass and were left intact. |

Evidence (new): `qa/alignment/after/agent4/*.png`, `qa/alignment/after/agent4/verification.json`.

## Exact removals (and why)

Removed from `ThemeBuilder.tsx` (all global appearance/token editing moves to Agent 3's Designer):

- `themeName`, `appearance`, `density` fields.
- Typography controls (`bodyFont`, font scale, heading fonts, sizes, weights, line height, letter spacing, transform, text/link colors).
- Spacing/layout controls (page padding, gaps, content width, transition speed, sidebar position/width, header height/sticky/alignment, section style, background texture, scrollbar, hover animation).
- All 75 global color controls (general + 9 collapsible `COLOR_GROUPS`) and the light/dark mode switch in this panel.
- Global design tokens (`radiusScale`, `borderStyle`, `focusOffset`, `anchorGutter`) and "Fix all colors".
- Navigation visibility/label editing and custom sections CRUD.
- The duplicate `hydrate()` effect (hydration is already done once by `Providers.tsx`).
- The derived `appearance` sync effect (`useThemeModeAuthority`); mode authority stays in `themeStore.ts` / `ThemeToggle`.

Removed duplicate instance:

- `ThemeBuilderDrawer` (a second `<ThemeBuilder />`, a second `hydrate()` effect and duplicate DOM labels) was unmounted and its now-unused component file deleted. The compatibility route `/en/theme-builder` still redirects to `/en/theme-designer`.

No preset UI exists outside `ThemePresetLibrary`: no preset `<Select>` in my files; headless DOM check found 0 selects containing "Professional Blue" on the live page (Agent 3 removed the Studio Select too). No empty stub panels remain.

## What remains

- **ThemeBuilder**: active theme name badge, saved/unsaved badge, auto-save checkbox, Undo, Redo, Save (`persist`) — all delegated to `useThemeBuilderStore` actions.
- **ThemePresetLibrary**: shared server profile load/save, built-in presets (preview/restore/default), saved themes (save/rename/duplicate/delete/favorite/default), preview bar, import/export/reset, with confirmation dialogs.
- One preset UI, one builder instance, one store, one persistence path. No `localStorage` writes, no API calls and no new theme state were added in the UI.

## Layout / accessibility fixes

- Preset library is now an always-open `<section>` (was `<details>`, inconsistent with surrounding open panels), with no arbitrary absolute positioning.
- Preset cards use `grid sm:grid-cols-2 xl:grid-cols-3`, `h-full flex flex-col justify-between` for consistent heights; saved-theme rows use the same pattern.
- Shared-profile bar, save-theme bar and bottom action bar use `flex-wrap` + `min-w-0 flex-1` inputs and `shrink-0` buttons; no clipped labels in measured geometry for my panels at 320–1920px.
- All inputs keep `aria-label`; status text uses `role="status"` / `role="alert"`; only existing `panel/panel-header/panel-body/section-title/control-input/theme-library-item` classes and shared UI primitives are used.

## Agent 5 integration (DB persistence)

- Existing store actions used unchanged: `saveTheme`, `applySavedTheme`, `duplicateTheme`, `renameTheme`, `deleteTheme`, `toggleFavorite`, `setDefaultTheme`, `importConfig`, `exportConfig`, `reset`, `beginPreview`/`endPreview`, `loadSharedProfile`, `saveSharedProfile`, plus `setAutoSave`/`persist`/`undo`/`redo`. Saves reach the DB through the store's existing `commit()` → `enqueueScopedSave()` path.
- Loading/error/success feedback: async shared-profile actions use a `busy` guard (buttons disabled) and `role="status"`/`role="alert"` lines; failures keep local config intact (no reset on failure). Sync lifecycle actions report success/error inline. Import errors remain inside the dialog (test selector preserved).
- **Scope coordination**: Builder never calls `setThemeScope`. Agent 3's Designer now owns the scope selector and applies changes immediately (`Save to database`, `Reload`, `Reset scope`). The store defaults to `{scope:"global"}`, so preset/saved-theme actions write globally unless the user explicitly selected a page/component scope in the Designer. Forcing `setThemeScope({scope:"global"})` from the Builder would overwrite that explicit choice and re-fetch/replace config, so I deliberately did not add it. This satisfies "preset applies globally by default unless explicitly scoped" without fighting the Designer. Flagging this interpretation to the parent.

## Verification

Commands (from `restaurant-pos/`):

- `yarn workspace @restaurant-pos/web typecheck` — 2 remaining errors, both in `tests/theme/themeScopedConfig.test.ts` (Agent 5-owned: lines 85 and 263). **No errors in any Agent 4 file.**
- `yarn workspace @restaurant-pos/web lint` — clean (0 errors, 0 warnings).
- `yarn workspace @restaurant-pos/web exec eslint <my 6 files>` — clean.
- `yarn workspace @restaurant-pos/web test -- tests/settings/themeBuilder.test.tsx tests/settings/themeWorkspaces.test.tsx` — **2 files, 22 tests passed**.
- Full `tests/theme tests/settings` run — all pass except Agent 5's `themePersistence.test.tsx:82` (see Remaining issues).
- Headless Playwright verification (in-app browser was disconnected; used `@playwright/test` against the running dev server at `http://127.0.0.1:3000`, login `admin@pos.com` / `password123`). Raw data: `qa/alignment/after/agent4/verification.json`.

Browser results:

- `/en/theme-builder` → final URL `http://127.0.0.1:3000/en/theme-designer` (compatibility redirect works).
- At 320, 375, 430, 768, 1024, 1366, 1440, 1920: exactly 1 `[data-testid="theme-lifecycle"]`, 1 preset library, 0 `[data-global-setting]`, no "General theme settings" heading, no floating builder button, 0 preset selects, `document.scrollWidth - innerWidth = 0`.
- Light and dark (`data-theme="dark"`) screenshots captured; panels use tokens and keep contrast in both modes.
- Lifecycle: apply "Professional Blue" → status "Theme applied.", config `themeName = "Professional Blue"`; save "Agent4 QA Theme" → 1 local copy; duplicate → 2; reload → still 2 (no accidental extra records).
- Server check (`GET /api/enterprise/resources/themeProfiles?search=theme-designer-workspace`) → `total: 0` (no duplicate shared profile records). `GET /api/settings/theme-config?scope=global` → `theme:global` version 1, `themeName: "Professional Blue"`, updated after the preset apply — preset persisted globally.
- No page/console errors recorded during verification.

Screenshots (all under `qa/alignment/after/agent4/`):

`theme-designer-320.png`, `theme-designer-375.png`, `theme-designer-430.png`, `theme-designer-768.png`, `theme-designer-1024.png`, `theme-designer-1366.png`, `theme-designer-1440.png`, `theme-designer-1920.png`, `theme-designer-1366-dark.png`, `theme-designer-375-dark.png`, `theme-preset-library-1366.png`, `theme-preset-library-375.png`.

## Remaining issues (not in my scope)

1. `tests/theme/themeScopedConfig.test.ts:85,263` — typecheck errors in Agent 5's test (`envelope(...)` missing `scope`; partial component override type). Blocks full-repo typecheck.
2. `tests/theme/themePersistence.test.tsx:82` (Agent 5) fails: it expects `screen.getByLabelText("Theme name")` inside `<ThemeBuilder />`. That control was deliberately removed per the ownership split; Agent 3's Studio now owns `themeName` (`ThemeDesignerStudio.tsx:229`). Suggested fix: render `<ThemeDesignerStudio />` there or assert the store/badge instead. I did not edit Agent 5's test.
3. Geometry probe reports clipped labels for AppLayout bottom-nav items ("Executive Dashboard", "POS Terminal", …) at 320/375/430 and Studio device chips ("desktop", "tablet", "mobile") plus breadcrumb text at 1366/1440. None are in my panels; they belong to the navigation/Studio owners.
4. Agent 5's scoped actions are surfaced in Agent 3's Studio scope bar; the Builder intentionally has no duplicate scope/version bar.

## Summary to parent

Done: one ThemeBuilder instance on `/theme-designer`, duplicate drawer removed; all global appearance/token controls removed from the Builder and left to the Designer; one preset UI in `ThemePresetLibrary`; lifecycle-only panel with store-delegated save/apply/history/import/export/reset/shared-profile actions and clear feedback; always-open responsive library with consistent card/action-bar layout; typecheck/lint clean for my files and 22/22 of my tests passing. Live verification at 320–1920 in light/dark shows no duplicate controls, no overflow in my panels, working `/theme-builder` redirect, preset persistence to `theme:global` (version 1), and zero duplicate server profile records. Needs parent attention: Agent 5's two typecheck errors and its persistence test assertion against the now-removed "Theme name" input.
