# Sidebar redesign verification (2026-11-30)

## Change

Two-tier sidebar in `apps/web/src/components/layout/AppLayout.tsx`, styled with Tailwind v4 utilities:
a 56px section icon rail plus a collapsible nav panel with a header chevron. Clicking a rail icon selects
that section: the panel header shows its name and the panel lists only that section's links, so no other
group menus appear below. Desktop uses the same bundled web build; terminal mode still hides the sidebar.

Group labels moved to sentence case at their source (`packages/shared/src/enterpriseCatalog.ts` and
`packages/shared/src/locales/en.json`) so the catalog/translation parity test stays valid.

## Verified

| Command | Result |
| --- | --- |
| `bun run typecheck:web` | exit 0 |
| `bun run test:web` | 91 files, 433 tests passed, exit 0 (includes a new test asserting only the selected section renders) |
| `bun run build:web` | compiled, 275 static pages generated, standalone server prepared, exit 0 |
| In-app browser against the built server | sidebar rendered: rail, panel header with collapse chevron, grouped sections, nested links with active state |

Tailwind emitted the collapsed-state selectors: `.group[data-sidebar-collapsed=true] .group-data-\[sidebar-collapsed\=true\]\:...`
found in `apps/web/.next/static/chunks/0wk4vrgcoeb84.css`.

Desktop serves a separate bundled copy, so the new build was copied with `bun run prepare:web` from `apps/desktop`.
Verified in `apps/desktop/resources/web`: 0 files contain the old `sv-nav-section__header` markup and 2 contain
the new collapsed-state selectors. The desktop app must be restarted to load the refreshed bundle.

## Unresolved

- Authenticated browser verification used the documented demo login `admin@pos.com` / `password123`.
  Login returned "Email, username, or password is incorrect." because no seeded local backend was running,
  so the screenshot was taken with an injected local session user. API-backed widgets on the page showed
  their error state; the sidebar itself rendered from the catalog.
- The final sentence-case label and +16px panel width changes were verified by typecheck, tests and build,
  not by a second screenshot (the auth guard blocked re-entry after the failed login).
