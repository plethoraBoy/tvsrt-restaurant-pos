# Skyview POS agent instructions

This file routes agents inside the POS repository. It does not replace platform rules already checked in (for example `apps/web/AGENTS.md` for Next.js). Preserve those files and merge changes instead of overwriting them.

## Direction

Read `DESIGN.md` before any UI or visual work. It records the restaurant-first palette, token rules, responsive behavior, and platform differences. The active anti-slop mode is `after`: audit existing UI first, list numbered findings, then fix approved items. Do not introduce a second design system.

## Engineering rules

- Read the code and its callers before editing. Reuse existing components, helpers, and services.
- Add no dependency unless the existing stack cannot do the job. Do not migrate package managers.
- Never remove validation, error handling, security checks, or accessibility to make a build pass.
- Business logic with money, state, security, or sync behavior needs a small test with each change.
- Run the affected tests after each change. Report actual output, not an assumption.
- Keep API contracts, database records, and deployment env names unchanged unless a migration is explicitly approved.

## Ownership

- `apps/web/`: web workstream. Respect its `AGENTS.md`.
- `apps/desktop/`: Electron workstream.
- `apps/mobile/`: Android workstream.
- `tests/` and `scripts/`: QA and operations. Coordinate before editing shared harnesses.
- Root config, `DESIGN.md`, and this file: lead architect only.

Shared packages are vendored under `packages/` and declared as Bun workspaces in the root `package.json`. The backend source still lives in the sibling `tvsrt-backend` repository, which another active session owns. Treat that repo as read-only from here; integrate changes through the API contract, and resolve ownership conflicts before merging.

Root commands: `bun install --frozen-lockfile`, `bun run build:web`, `bun run test:web`, `bun run typecheck:web`. Bun 1.4.5 is pinned by `packageManager`; `bun.lock` is the only lockfile.

## Verification

Record verified and unresolved issues in `docs/` with the command and result. Do not mark a feature complete without a test or a runnable check. Report blockers that need credentials or external access instead of inventing results.
