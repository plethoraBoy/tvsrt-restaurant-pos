# Tailwind CSS + NativeWind Migration Checklist

This checklist records the completed Skyview POS unified design-system migration and the evidence used to verify it.

| Phase | Scope | Status |
|---|---|---|
| 1 | Repository audit (web, mobile, packages, legacy component library, themes, navigation, tests) | Complete |
| 2 | Framework installation (Tailwind for Next.js, NativeWind for Expo/RN) | Complete |
| 3 | Centralized design tokens and professional light/dark presets | Complete |
| 4 | Reusable web/native component libraries | Complete |
| 5 | Legacy component library migration and dependency removal | Complete |
| 6 | Theme engine: runtime tokens, persistence, import/export, system mode | Complete |
| 7 | Full-page Theme Designer in left sidebar with per-component controls | Complete |
| 8 | Component Preview Studio using real shared components | Complete |
| 9 | Full-page Theme Builder in left sidebar with layout/density controls | Complete |
| 10 | Sidebar, navbar, and responsive navigation redesign | Complete |
| 11 | Apply design system to every existing web module | Complete |
| 12 | NativeWind mobile redesign preserving auth/session/navigation | Complete |
| 13 | QA: lint, typecheck, tests, builds, responsive and functional verification | Complete |
| 14 | Versioned component theme config, scoped component tokens, presets, and isolated light/dark previews | Complete |

## Audit outputs

- Web architecture: Next.js `16.4.6`, React `19.3.0`, Tailwind CSS `4.3.3`, CSS-first `@import 'tailwindcss'` with `postcss.config.mjs` using `@tailwindcss/postcss`. No `apps/web/tailwind.config.*` exists. Web styling flows through `packages/ui/src/styles/tokens.css`, `apps/web/src/app/globals.css`, and shared `@restaurant-pos/ui` components.
- Mobile architecture: Expo `58.0.26`, React Native `0.88.1`, React `19.3.0`, NativeWind `4.2.7`, Tailwind CSS `3.4.19`. `apps/mobile/tailwind.config.js` and NativeWind `className` usage remain materially active across mobile screens; mobile session, auth, routing, and NativeWind compatibility aliases are preserved.
- Legacy component library inventory: 0 package-manifest dependencies, 0 yarn.lock entries, 0 source imports, 0 remaining wording references. Compatibility names still resolve through `@restaurant-pos/ui`.
- Theme/token inventory: Authoritative tokens are in `DESIGN_TOKENS` and `packages/ui/src/styles/tokens.css`. Runtime theme writes are centralized in `themeBuilderStore.ts`; no stale drawer-only tokens, z-index layers, width tokens, or animations remain. The persisted config is version `2`, sanitized on hydration, and safely migrates older configs.
- Component library inventory: `@restaurant-pos/ui` is the single web component system. The typed registry exposes 25 genuinely reusable shared components; unavailable feature-only or missing components are listed separately. Studio previews render real shared components rather than mock markup or screenshots.
- Theme workspaces: General contains only app-wide settings. Component-specific editing lives exclusively in the three-panel Component Preview Studio under `/theme-designer`; `/theme-builder` remains the layout/density workspace. No `Components` tab or duplicate token editor remains.
- Component isolation: Button, Card, Input, Table, Toast, Modal, and other component families consume dedicated scoped CSS variables and data attributes. Toast Success overrides affect success toasts only, and light/dark component overrides are stored and applied independently.
- Theme presets: Balanced, Professional Blue, Modern Minimal, Dark Enterprise, Soft Neutral, High Contrast, and Custom Theme are available alongside saved-theme create, duplicate, rename, delete, import, export, set-default, preview, and restore-defaults actions.
- No-flash path: The inline theme script writes only explicit stored component overrides; registry defaults remain in CSS/store, and stale mode-specific overrides are cleared when the active mode or configuration changes.
- Risk register:
  - Desktop Vite build emits a non-blocking chunk-size warning for the bundled client script; all builds complete successfully.
  - Mobile verification was performed via Metro export/build and static QA; no physical-device matrix was available in this environment.
  - Offcanvas navigation at mobile widths is intentionally translated outside the viewport; QA excludes it from page horizontal-overflow checks.

## Acceptance evidence

- [x] Actual Tailwind CSS configured for the Next.js app.
- [x] NativeWind configured for the Expo/RN app.
- [x] No unintended legacy component library dependencies, imports, or wording remain.
- [x] Theme Designer and Theme Builder are left-sidebar full-page destinations under `SYSTEM & ADMINISTRATION` (`/en/theme-designer`, `/en/theme-builder`), not permanent drawers.
- [x] Global and per-component customization persist and affect real components; presets, per-property/per-mode/component resets, reset-all, import/export, copy JSON, undo/redo, contrast warnings, and accessible suggestions are present. Component-specific editors appear only in the Component Preview Studio.
- [x] All existing modules use the shared design system through global tokens and shared components; POS, orders, kitchen, inventory, customers, staff, finance, reports, settings, admin, and theme workspaces were exercised in QA.
- [x] Responsive checks pass at 320/375/390/430/768/1024/1280/1440/1920 px. All 36 route-width combinations had zero horizontal page overflow; no misaligned icons, clipped controls, broken navigation, or unusable controls were found. Sidebar favourite/pin controls, header icon buttons, language/theme switchers, table sort headers, switches, and theme sliders meet a 24px minimum hit area.
- [x] Lint, typecheck, tests, audits, and production builds pass.

## Validation log

| Command | Result |
|---|---|
| `yarn typecheck` | Passed (all workspaces) |
| `yarn lint` | Passed (all workspaces) |
| `yarn design:audit` | `Web design-system audit passed (2 source roots).` |
| `yarn i18n:audit` | `i18n catalogs match (1286 keys).` / `Web i18n usage audit passed (771 static keys, 23 dynamic namespaces).` |
| `yarn security:audit` | `No audit suggestions` |
| `yarn test` | Passed across all workspaces; web workspace: 38 files / 211 tests |
| `yarn build` | Passed backend, desktop, mobile Expo export, and web production build (69 generated pages, standalone server prepared). The earlier transient web-worker exit was resolved; the final full rerun passed cleanly. |

## Functional QA notes

- Login was verified end to end in the browser: `POST /api/auth/login` returned `200`, the session persisted in local storage, and the app redirected to `/en` with the dashboard rendered.
- Theme Builder responsive preview buttons (`Desktop` / `Tablet` / `Mobile`) update `aria-pressed` state and apply the active class without console errors.
- Final CDP QA verified 25 registered components, 108 interaction states, component/light-dark isolation, reload persistence, all seven presets, mode copy/reset/dark-only overrides, full reset, and real toast controls. Button, Card, Input, Table Header, Toast Success, and Modal overrides affected only their own scoped variables.
- Final responsive QA covered 36 route-width combinations across the dashboard, POS, Theme Designer, and Theme Builder at 320/375/390/430/768/1024/1280/1440/1920 px: zero document overflow, zero visible controls below 24px, zero console errors, and zero network errors.
- At 320px, table sort headers remain inside intentionally horizontally scrollable table surfaces, while pagination wraps into view.
- Backend health was available at `http://localhost:4000/health` during QA.
