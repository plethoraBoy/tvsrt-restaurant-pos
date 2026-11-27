# Agent 2 result — navigation, breadcrumbs, shell and sidebar redesign

Root: `restaurant-pos/`. All work is on the existing codebase; no new routes, pages,
or state libraries were introduced. Auth, RBAC, permissions, search, notifications,
theme/locale switchers and all business pages are preserved.

---

## 1. Files changed

| File | Change |
| --- | --- |
| `apps/web/src/config/navigation.ts` | Real mobile keys, destination dedupe, single breadcrumb builder, quick-action retarget |
| `apps/web/src/components/layout/AppLayout.tsx` | Breadcrumb consumer, theme test hook, dark structural sidebar redesign, user-card menu, topbar gap fix, dark bottom nav |
| `apps/web/src/app/[locale]/(app)/page.tsx` | Dashboard module cards mapped to real catalog keys |
| `apps/web/src/app/[locale]/(app)/admin/layout.tsx` | Admin breadcrumb uses catalog keys and real routes |
| `apps/web/src/components/enterprise/EnterprisePageShell.tsx` | Removed duplicate breadcrumb |
| `apps/web/tests/layout/navigation-config.test.ts` | Asserts real mobile keys, dedupe and breadcrumb behaviour |
| `apps/web/tests/dashboard/moduleCards.test.ts` | Asserts card-id → nav-key mapping is actually used |
| `apps/web/tests/layout/appLayout.test.tsx` | Updated for deduped canonical key and new switcher mocks |

In scope but intentionally **unchanged** (no defect required an edit):
`navigationStore.ts`, `NavSearchDialog.tsx` (already dedupes search results by `to`),
`useHash.ts` (already patches pushState/replaceState), `enterprise/[key]/page.tsx`,
`NavigationLayoutControls.tsx`, `packages/shared/src/enterpriseCatalog.ts`,
`backend/src/nest/enterprise/enterprise.registry.ts`.

### Why the catalog and backend registry were not edited

`tests/enterprise-coverage.test.mjs` freezes the catalog at **164 items / 68-1-39-46-10
surfaces** and explicitly allowlists the five repeated destinations. Removing entries would
break that owned-by-another-agent test and the backend parity test. Deduplication is therefore
implemented at the **navigation registry** (`navigation.ts`), which is the single source for
every rendered nav surface, while the catalog remains the frozen API/resource registry.
Consequence: catalog and registry stay identical and the parity test passes unchanged.

---

## 2. Routing / permission defects fixed

1. **Mobile bottom nav (D1).** `mobilePrimaryNavIds` now pins the real catalog keys
   `executiveDashboard`, `posTerminal`, `orderManagement`, `kitchenDisplaySystem`. The legacy
   type `LegacyMobileNavKey` was removed. Live check: four labelled items render in the bottom
   bar at 320/375/430px.
2. **Dashboard module cards (D2).** `(app)/page.tsx` keeps the ten stable card ids but looks
   each one up through an explicit `navId` (`posTerminal`, `orderManagement`,
   `kitchenDisplaySystem`, `tableManagement`, `menuEngineering`, `inventoryDashboard`,
   `customerCrm`, `salesReports`, `branchOverview`, `applicationSettings`). Live check: all
   ten cards render; permission filtering still uses `can(entry.permission)`.
3. **Dead theme hook (D3).** `AppLayout` now checks `item.id === "themeAppearance"`, so the
   `data-testid="theme-nav-entry"` hook works (verified count = 1).
4. **Duplicate destinations (D4).** `DUPLICATE_NAV_KEYS` drops the second entry of each pair
   (`businessSettings`, `expiryTracking`, `executionHistory`, `whatsapp`, `approvalCenter`),
   keeping the first-defined canonical entry. `QUICK_ACTION_KEYS` was retargeted from
   `businessSettings` to `organizationSettings`. Live check: zero duplicate hrefs in the
   sidebar; 158 nav links (159 navigable items minus the action button).
5. **Breadcrumbs (D5).** One builder, `buildBreadcrumbTrail()` in `navigation.ts`, derives
   trails from the catalog/visible sections and the real route hierarchy. It handles base
   routes, hash deep links (base route kept as a linked crumb), `/enterprise/<key>` workspaces,
   admin routes, and a humanised fallback for non-nav routes — no `nav.dashboard` fallback.
   `AppLayout` consumes it; `EnterprisePageShell`'s duplicate breadcrumb was removed;
   `admin/layout.tsx` now uses `nav.roleManagement` / `nav.mobileAppManagement` /
   `nav.backendApiManagement` and real routes. Verified live:
   `/orders#PENDING` → `Home › Service Operations › Order Management › Pending Orders`;
   `/admin/backend` → `Home › System Administration › Backend & API Management`.
6. **No broken links (D7).** Live sweep of all **128 unique rendered nav paths** returned zero
   HTTP failures. `enterprise-coverage.test.mjs` also confirms every catalog surface maps to a
   real page file.
7. **Measured shell defects.** User card / Sign-out overlap removed (the card now opens a
   dropdown; no sibling sign-out button). Nav-group label clipping removed at 320–430px by
   allowing parent labels to wrap. Topbar sibling gaps are now a single `gap-2` utility;
   measured spread at 1920px went from ~253–286px to **0px**.

---

## 3. Sidebar redesign (extended directive)

Implemented entirely in `AppLayout.tsx` with Tailwind utilities and scoped arbitrary colours;
`tokens.css` and `globals.css` were not touched.

- **Dark surface in both modes.** `<aside>` uses `bg-[#0b0b0f]` with `border-r border-white/10`
  and monochrome white-opacity text/hover/focus utilities. Playwright measured
  `rgb(11, 11, 15)` in light **and** dark app modes, including the mobile drawer and bottom nav.
- **Brand/workspace switcher.** Top block: blue rounded tile with the exact `BrandMark`
  (`surface="dark"`), two lines from `app.name` / `app.shell.tagline`, and `ChevronsUpDown`.
  It reuses the existing branch-switching behaviour (same `["branches"]` query,
  `useAuthStore.updateUser`, `connectSocket`, `invalidateQueries` as `BranchSelector`); no new
  page or route. It is non-interactive for users without branch permissions, matching
  `BranchSelector`.
- **Structural parent/child hierarchy (per clarification).** Each of the 13 real catalog
  sections is a parent row with the section icon, small muted uppercase label and a right
  `ChevronRight` that rotates to point **down** when expanded (`aria-expanded` on the button).
  Its items are children in an indented `<ul>` with `ml-[19px]`, `border-l border-white/10`
  (thin vertical guide line) and `pl-3`; child text is `text-[13px] text-white/60`. Hierarchy
  is expressed by indentation + guide line + chevron state — **not** by coloured tiles,
  badges or child-row colours. Live DOM: 13 parent rows, 13 guide lists, 159 child rows.
- **Active state** is only a current-route marker (`bg-white/10`, white text, inset white left
  indicator), never the hierarchy signal. Active highlighting verified on `/` and `/orders#PENDING`.
- **User card.** A single `DropdownTrigger` with round avatar, name, role/email line and
  `ChevronsUpDown`; the menu exposes **Sign out**. The separate absolutely positioned logout
  button is gone, eliminating the 44×44 overlap. Verified: clicking the card shows one
  "Sign out" action; measured intersection width **0px** at 320/375/430 and desktop widths.
- **Collapse control.** A compact `ChevronsLeft` button sits in the sidebar header (md+); the
  existing topbar toggle remains. Collapsed mode renders icons only (no chevrons or guide
  lines) with `Tooltip side="right"`; measured no horizontal overflow and no guide lists.
- **Scrolling / responsiveness.** The nav uses `min-h-0 flex-1 overflow-y-auto overflow-x-hidden`;
  the drawer keeps its backdrop and `z-40` above the `z-30` bottom nav. Measured zero
  horizontal page overflow at all eight widths and zero sidebar/main overlap in the closed
  state (overlap only occurs intentionally while the drawer is open).

---

## 4. Commands and results

| Command | Result |
| --- | --- |
| `corepack yarn workspace @restaurant-pos/web typecheck` | Owned files clean. Fails only on 2 pre-existing/concurrent **theme-agent** errors in `tests/theme/themeScopedConfig.test.ts` (missing `scope` in `ThemeConfigSelector`; missing `dark` in `ComponentThemeModeValues`). Not in my scope; not caused by these changes. |
| `corepack yarn workspace @restaurant-pos/web lint` | Pass (no output) on final state. Earlier failures were in `ThemeDesignerStudio.tsx`, owned by the theme agent. |
| `corepack yarn workspace @restaurant-pos/web test --run tests/layout/navigation-config.test.ts tests/dashboard/moduleCards.test.ts tests/layout/appLayout.test.tsx` | **3 files / 23 tests passed.** |
| Full `corepack yarn workspace @restaurant-pos/web test --run` | All layout/nav/dashboard tests pass; 4 theme test files remain failing from the concurrent theme work (not owned here). |
| `node tests/enterprise-coverage.test.mjs` | **8/8 passed**, including `shared catalog keys and backend registry keys match exactly`. |
| Playwright sweep of 128 unique nav hrefs | **0 failures** (all HTTP < 400). |
| Playwright geometry at 320/375/430/768/1024/1366/1440/1920 | Sidebar bg `rgb(11,11,15)`; 13 parent rows / 13 guide lists / 159 children; label clipping 0; topbar gap spread 0; no horizontal overflow; no user-card overlap; bottom nav shows 4 real items. |

---

## 5. Evidence

Captured with Playwright against `http://127.0.0.1:3000` (backend :4000 healthy), signed in as
`admin@pos.com` / `password123`. Files are under `qa/alignment/after/agent2/`:

- `before-<width>-root.png` — copied baseline from `qa/alignment/before/<width>/001-root.png`
- `<width>-root.png` — redesigned shell at 320, 375, 430, 768, 1024, 1366, 1440, 1920
- `<width>-drawer.png` — mobile drawer open at 320, 375, 430
- `1440-dark.png` — dark app mode (dark sidebar unchanged)
- `1440-collapsed.png` — collapsed, icon-only sidebar

Visual pass is **not claimed**; the above are DOM measurements plus screenshots for human review.

---

## 6. Remaining issues / notes

- At the time of the original report, two theme-agent TypeScript errors and four theme-agent
  test failures existed outside this scope. The theme agent has since resolved them; the final
  full-suite run (section 8) is green.
- `tests/enterprise-coverage.test.mjs` freezes a 164-item catalog and explicitly allowlists
  the duplicate routes; the five duplicate nav entries are therefore deduped in the navigation
  registry rather than deleted from the catalog/backend registry. If the parent later chooses
  to delete them from the catalog, that test's count/surface assertions and the backend mirror
  must be updated in the same change.
- The `enterprise/theme-profiles` API-only route remains outside the public catalog (audit D4
  note); untouched as it belongs to another agent's area.

---

## 7. Summary to parent

Agent 2 completed all eight required routing/permission/breadcrumb fixes and the extended dark
sidebar redesign without changing the catalog or backend registry. The mobile bottom nav and
dashboard cards now use real catalog keys, the theme test hook is live, duplicate nav targets
are collapsed to one canonical entry, breadcrumbs come from one route-derived source, and all
128 live nav paths resolve. The new sidebar is a fixed dark charcoal shell with a brand/workspace
switcher wired to existing branch behaviour, structural parent/child rows (chevron + indented
guide line, not colour), a sign-out dropdown that removes the measured overlap, collapsed
tooltips, and a matching dark mobile drawer/bottom nav. Owned typecheck/lint/tests and the
enterprise parity test pass; the only outstanding failures belong to the concurrent theme work.

---

## 8. Follow-up pass — active / text visibility / hover / focus states

**User directive:** "the proper active, text visibility hover, fix all in the sidebar."
This was a focused state-and-contrast pass on the existing shell; routing, permissions,
breadcrumbs and all other agents' files were left untouched.

### 8.1 Exact files modified in this pass

| File | Change |
| --- | --- |
| `apps/web/src/components/layout/AppLayout.tsx` | Contrast, active, hover, focus, chevrons, tooltips and empty-section guards (only file with source changes) |
| `apps/web/tests/layout/appLayout.test.tsx` | Added regression test "gives the active child and its parent distinct structural states" |
| `docs/rework/AGENT2_RESULT.md` | This section |
| `qa/alignment/after/agent2/state-*.png` + `states-measurements.json` | New evidence files (earlier evidence was not overwritten) |

No CSS files (`tokens.css`, `globals.css`), theme files, business pages, routing or permission
logic were changed.

### 8.2 Fixes applied

- **Active child** — distinct lighter surface `bg-white/[0.16]`, a 3px inset **left accent**
  (`rgba(255,255,255,0.9)`), bright `text-white` label and icon, and a stronger hover
  (`hover:bg-white/[0.2]`). The right-hand dot was removed in collapsed mode so the accent is
  always the active marker.
- **Active parent** — a section containing the active child is now marked with
  `data-section-active="true"`, a subtler 3px inset left accent, white label/icon/chevron, and a
  brighter child guide line (`border-white/35` vs `border-white/15`). This is structural
  (accent + guide + chevron), not colour-only.
- **Text visibility** — no faint `/35` or `/45` text remains on the dark surface. Primary text
  (workspace name, section labels, user name, active rows, hover rows) is `text-white`;
  secondary text (tagline, role/email, inactive rows, icons, chevrons) is `white/70–75`.
- **Hover** — every interactive control has a visible surface transition (`duration-150`):
  parent/child rows `white/12`, brand switcher, user card, collapse/close toggles `white/16`,
  bottom-nav items `white/12`; all set `hover:text-white`.
- **Chevrons** — parent chevrons `text-white/70` (active parent `text-white`), rotate to `90deg`
  when expanded; child guide line `border-white/15`, brightened for an active section.
- **Focus** — all sidebar and bottom-nav controls use
  `focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2
  focus-visible:ring-offset-[#0b0b0f]` (bottom nav uses an inset ring).
- **Tooltips** — collapsed nav items keep Radix tooltips; collapsed brand switcher and user card
  now also have tooltips that work after Radix's ~700ms delay.
- **No ghost gaps** — collapsed/empty sections render no separator or list when a section has no
  permission-visible items.
- **Collapsed / mobile** — icons stay centred with the active inset accent; no clipping;
  drawer and bottom nav share the same contrast/hover/focus/active states.

### 8.3 Measured evidence (real browser, computed styles)

Playwright against `http://127.0.0.1:3000`, signed in as `admin@pos.com` / `password123`,
at 320/375/430/768/1024/1366/1440/1920 in **both** light and dark themes. Raw measurements:
`qa/alignment/after/agent2/states-measurements.json`.

| Check | Measured result (identical at all 8 widths × 2 themes) |
| --- | --- |
| Active child row | background `white/0.16`, text `rgb(255,255,255)`, inset accent `rgba(255,255,255,0.9) 3px 0 0` |
| Active parent row | `data-section-active`, inset accent `rgba(255,255,255,0.55) 3px 0 0` |
| Section label / workspace name / user name | `rgb(255,255,255)` |
| Secondary text (tagline, role/email) | `white/0.7` |
| Parent chevrons | `rgb(255,255,255)`, `rotate: 90deg`; **13/13 expanded** |
| Child guide line | `white/0.35` for active section, `white/0.15` otherwise |
| Hover (parent / child / user card / brand / collapse) | `white/0.12`, `white/0.2`, `white/0.16`, `white/0.16`, `white/0.16`; all `rgb(255,255,255)` |
| Keyboard focus ring | 2px offset ring `#0b0b0f` + 4px `white/0.7`, plus inset accent retained |
| Collapsed tooltip | visible text `Executive Dashboard` (brand: `Skyview POS · All branches`; user: `Admin User · Super Admin`) |
| Bottom nav | active `white/0.16` + white text + top inset accent; inactive `white/0.75`; transition `0.15s`; 4 links |
| Overflow / clipping / page errors | none / none / none |

New screenshots (no overwrite of earlier files): `state-<width>-light.png`,
`state-<width>-dark.png` (8 widths each), `state-1440-hover.png`, `state-1440-focus.png`,
`state-1440-collapsed.png`, `state-1440-collapsed-tooltip.png`, `state-375-bottomnav.png`.

### 8.4 Verification after this pass

- `corepack yarn workspace @restaurant-pos/web typecheck` — pass
- `corepack yarn workspace @restaurant-pos/web lint` — pass
- `corepack yarn workspace @restaurant-pos/web test --run` — **66 files / 333 tests passed**
- `node tests/enterprise-coverage.test.mjs` — **8/8 passed**

Visual approval by a human is **not claimed**; the above are computed-style/DOM measurements
plus screenshots for review.
