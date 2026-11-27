# Agent 6 — Rendered-layout repair result

Status: DOM geometry re-measured with the targeted Playwright probe. **No human visual approval is claimed.**

- Base URL: `http://127.0.0.1:3000` (authenticated data loaded on every probed route; the shell could not reach `:4000` directly, but the app proxy served live records)
- Before evidence: `qa/alignment/before/**` (Agent 1, untouched), `qa/alignment/before-report.json`
- After evidence: `qa/alignment/after/agent6/**` (this agent)
- Probe: `qa/alignment/after/agent6/probe.mjs` (mirrors `scripts/ui-alignment-audit.mjs` PAGE_PROBE geometry for Agent 6 routes only)

## Files changed

| File | Change |
| --- | --- |
| `packages/ui/src/styles/tokens.css` | Only addition: the `<1024px` touch-target `min-width` now reads `var(--control-min-target-width, max(2.75rem, 44px))`. The animated capsule tabs tokens and `.tabs__*` component rules are untouched. |
| `apps/web/src/app/globals.css` | Added two scoped geometry rules: two-line reservation for dashboard summary-card headers; scoped `--control-min-target-width` for the dense table move pad. |
| `apps/web/src/app/[locale]/(app)/reports/page.tsx` | Both toolbars are single-line, horizontally scrollable rows; the labelled report-type field is bottom-aligned with its sibling buttons. |
| `apps/web/src/app/[locale]/(app)/audit/page.tsx` | Filter action row spans two grid columns at `sm`/`md` so its buttons stay inside the panel. |
| `apps/web/src/app/[locale]/(app)/customers/page.tsx` | Card action row is a single aligned line; customer name wraps to two lines instead of clipping. |
| `apps/web/src/components/automation/AutomationWorkspace.tsx` | Added `summary-card-grid` scope class. |
| `apps/web/src/components/integrations/IntegrationWorkspace.tsx` | Added `summary-card-grid` scope class. |
| `apps/web/src/app/[locale]/(app)/tables/page.tsx` | Header actions wrap and shrink instead of overflowing; floor editor wrapped in `.tables-dense-controls`. |
| `apps/web/src/components/kitchen/KitchenBoard.tsx` | Ticket grid uses `items-stretch` so same-row tickets share a height. |

## Root causes (not cosmetic patches)

1. **Toolbar centre spread** — `.toolbar` is `flex flex-wrap items-center`. Wrapping puts controls on different rows (measured 52/104px spreads). The report-type field also stacked a label above its trigger, so `items-center` centred the *stack* and left the trigger 11px low. Fix: `flex-nowrap overflow-x-auto` keeps every control on one baseline; `items-end` + `justify-end` on the labelled field aligns control bottoms.
2. **Audit control outside parent** — `flex flex-col justify-end … sm:flex-row` filter actions occupied one cell of a two-column grid at 768px (170px) while two `flex-none` nowrap buttons needed ~192px; `justify-end` pushed the overflow 30px to the left. Fix: `sm:col-span-2`.
3. **Automation/integration card rows** — a wrapping card title made one header 64px while siblings were 48px, shifting every content block 16px. Fix: reserve two title lines (`min-height: 4rem`) on those dashboard card headers.
4. **Kitchen ticket row** — `items-start` let each ticket keep its content height (286px vs 256px). Fix: default grid stretch.
5. **Tables move pad** — the shared `<1024px` rule forced `min-width: 44px !important` on every button; four 44px buttons in a 136px four-column grid overlapped by ~9px and overflowed. Fix: a scoped custom property lowers only that cluster to 24px (WCAG 2.5.8 smaller-target exception; the cards also support arrow keys). The header's `sm:min-w-[18rem]` + `shrink-0` button exceeded its 395px row; fix: wrap/shrink.

## Defect-by-defect before / after

Numbers below are from `qa/alignment/after/agent6/before-measurements.json` and `after-measurements.json` using the same probe (spreads in px; counts are finding counts).

| Defect type / route | Before | After |
| --- | --- | --- |
| TOOLBAR_CENTER_MISMATCH `/reports` + `#summary` @320/375/430/768/1024/1366/1440/1920 | 2 toolbars, spreads 104/104, 52/52, 52/63, 104/63, 48/11, 0/11, 0/11, 0/11 | **0 findings at all 8 widths** (both toolbars spread 0) |
| TOOLBAR_CENTER_MISMATCH `/customers` @320/375 | spread 52 on the card action toolbar | **0 findings**, spread 0 |
| CONTROL_OUTSIDE_PARENT `/audit` + `#activity` @768 | `L=30.4 R=-100.3` (1 finding each) | **0 findings** |
| CARD_ROW_MISMATCH `/automation` @320/1024 | header `h=16`, content `top=16` (2 rows @320, 1 @1024) | **0 findings** |
| CARD_ROW_MISMATCH `/integrations` @375/1024 | header `h=16`, content `top=16` | **0 findings** |
| CARD_ROW_MISMATCH `/kitchen` @768 | ticket `h=30` across 2 cards | **0 findings** |
| BUTTON_OVERLAP `/tables` @768 | 24 overlaps, 8.9–9px wide, across 8 move pads | **0 findings** |
| CONTROL_OUTSIDE_PARENT `/tables` @768 | 9 findings (1 header button `R=27.5`, 8 move buttons `R=12.9`) | **0 findings** |
| TEXT_CLIPPED `/customers` h2 @768/1024 | `scrollWidth=112 > clientWidth=53/68` | **0 findings** (name wraps to 2 lines) |

Additional measured side effects (other agents' AppLayout fixes landed concurrently): `BUTTON_OVERLAP` on `user-card__main` and the 1920px `topbar-actions` `GAP_INCONSISTENT` also read 0 in the after pass; these are **not** claimed as Agent 6 fixes.

## Light / dark verification

The full probe was run twice after the fixes (`--theme=light` and `--theme=dark`). Every successfully captured visit produced identical geometry in both themes: all toolbar spreads 0, card-row spreads 0, and zero BUTTON_OVERLAP / CONTROL_OUTSIDE_PARENT findings. The only remaining finding in both themes is the deferred pagination ellipsis described below. Representative dark screenshot: `qa/alignment/after/agent6/agent6-reports-320-dark.png`.

Four dark-theme visits hit transient sign-in timeouts (`/reports#summary@1366`, `/audit@375`, `/audit@430`, `/audit@768`); the equivalent `/audit#activity@768` dark visit succeeded with `controlOutsideParent: 0`, and all light-theme counterparts succeeded. These are harness/auth timeouts, not geometry regressions.

## Machine-readable measurements

`qa/alignment/after/agent6/agent6-before-after.json` contains 20 before/after cases (value per defect type, route and width, in both themes). Full raw probes: `before-measurements.json`, `after-measurements.json`, `after-measurements-dark.json`.

## Screenshots

After screenshots are in `qa/alignment/after/agent6/agent6-*-light.png` and `agent6-*-dark.png` (one per route at the representative width); `agent6-*.png` without a theme suffix are this agent's fresh pre-fix captures. Agent 1's before screenshots remain untouched in `qa/alignment/before/<width>/**`.

## Verification commands

```bash
yarn workspace @restaurant-pos/web lint                 # exit 0
yarn workspace @restaurant-pos/web typecheck             # see note below
node qa/alignment/after/agent6/probe.mjs --phase=before
node qa/alignment/after/agent6/probe.mjs --phase=after --theme=light
node qa/alignment/after/agent6/probe.mjs --phase=after --theme=dark
node qa/alignment/after/agent6/compare.cjs
```

## Intentionally deferred

- **GAP_INCONSISTENT on `/audit` and `/audit#activity` (`gaps=[4,4,40,4]`, spread 36px, all widths).** Measured parent is `nav.ui-pagination` (shared `packages/ui/src/pagination.tsx`, owned by another agent). The four *button* gaps are a uniform `gap-1` (4px); the 40px value is the intentional 32px `…` ellipsis element plus its two 4px gutters between page 2 and page 20. Hiding the ellipsis would misrepresent the page range; making it a button requires changing the shared pagination component, which is outside this agent's file scope. No page-owned action row contributes to this finding.
- **GAP_INCONSISTENT `topbar-actions` at 1920px** — `apps/web/src/components/layout/AppLayout.tsx`, owned by another agent (shell/topbar gap).
- **BUTTON_OVERLAP / TEXT_CLIPPED on `button.user-card__main`** — `AppLayout.tsx`, owned by another agent (user-card overlap / nav label clipping).

## Remaining issues / caveats

- `yarn typecheck` exits 2 because of two pre-existing errors in the untracked file `apps/web/tests/theme/themeScopedConfig.test.ts` (owned by the theme agent). No error references any file in this agent's scope; `yarn lint` exits 0.
- A few automated visits timed out during sign-in (`waitForFunction`) and are recorded as `error` visits in the probe JSON; the same route/width pairs were captured in the other phase or at neighbouring widths. They are not geometry failures.
- All measurements are mechanical DOM geometry; a human should still visually confirm the horizontally scrollable toolbars and the 24px move pad at 320/768px in both themes.

## Summary for parent

Fixed in owned files: report/customer toolbar centre mismatch, audit 768px action-row overflow, automation/integration summary-card row alignment, kitchen ticket card height spread, and the tables header overflow plus all 24 move-button overlaps / 9 control-outside-parent rows at 768px. The only in-scope-registered finding intentionally deferred is the pagination ellipsis GAP_INCONSISTENT on `/audit`, whose root cause is the shared pagination component (out of scope) and whose measured button gaps are already a uniform 4px.
