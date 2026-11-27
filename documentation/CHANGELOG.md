# Changelog

All notable changes to the Restaurant POS system are recorded here. Work remains uncommitted in the
working tree until explicitly committed by the repository owner.

## Unreleased

### 2026-11-22 — Phase 1 UI/UX verification and fixes

- Ran the existing application before editing: `corepack yarn dev` started Next.js on `:3000` and the
  Express/Nest gateway on `:4000`; demo login succeeded; all primary routes rendered.
- Recorded the pre-change runtime baseline and issue assignments in `documentation/RUNTIME_BASELINE.md`.
- Removed the duplicated `Skyview POS` brand from the topbar breadcrumb; the topbar now shows only the
  current page label while the sidebar retains the product identity.
- Fixed the theme builder's raw `themeBuilder.presets.title` string by using the existing bilingual
  `section.presets` label from `themeBuilderLabels.ts`.
- Added a regression test asserting builder section labels come from the bilingual dictionary.
- Added `documentation/IMPLEMENTATION_CHECKLIST.md` for strict phase tracking.

### 2026-11-22 — Phase 0 baseline and discovery

- Recorded the detected operating mode as restaurant/cafe POS: dine-in, takeaway, delivery, kitchen,
  tables, GST invoicing, and Tamil/English receipts are present in the codebase.
- Ran baseline verification gates:
  - `yarn lint` — passed.
  - `yarn typecheck` — passed.
  - `yarn build` — passed (Next.js web, Express/Nest backend, Electron main/preload, Expo Android export,
    React/Vite legacy shell).
  - `yarn test` — passed (17 backend files / 56 tests, 25 web files / 136 tests, plus shared packages,
    hardware, receipts, desktop, POS core, API client, configuration, business logic, and validation suites).
  - `yarn i18n:audit` — passed (852 catalog keys; 433 static web keys; 21 dynamic namespaces).
  - `yarn security:audit` — passed with no high-or-above audit suggestions.
- Added this running changelog and the ADR-style decision log under `documentation/`.
- No business data, schema, storage keys, authentication flow, or API contract was changed during the
  baseline phase.
