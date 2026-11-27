# Architecture Decision Log

One line per decision, newest first. Decisions are implementation constraints for this engagement.

- ADR-2026-11-22-001 — Operate in **restaurant/cafe POS mode**; do not replace Kitchen/Tables with
  retail Returns/Exchanges because the codebase already implements restaurant domain flows.
- ADR-2026-11-22-002 — Preserve the existing Yarn 4 monorepo, Next.js App Router web app, Express
  gateway with mounted Nest services, Prisma schema, RBAC model, storage keys, and offline queue
  contracts instead of introducing parallel systems.
- ADR-2026-11-22-003 — Work in explicit phases; report changed files, verification, and remaining work
  before starting the next phase.
- ADR-2026-11-22-004 — Never reset or delete user data; schema changes require forward migrations and
  documented rollback SQL.
- ADR-2026-11-22-005 — Use the existing theme builder, theme store, and CSS token layer for the global
  Theme Designer and WCAG contrast work; do not add a second theme provider or drawer.
- ADR-2026-11-22-006 — Record baseline gate results before making Phase 1 fixes so regressions can be
  distinguished from pre-existing conditions.
