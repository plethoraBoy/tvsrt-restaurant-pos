# Vertical Tabs redesign — implementation result

**Date:** 2026-11-23
**Scope:** dedicated `VerticalTabs` component in `@restaurant-pos/ui`; horizontal `Tabs` remains a separate, unchanged component.

## Requirement

The user rejected the earlier shared-orientation implementation: **"ur not added vertical tabs in my project , insopiration given , horitnal is diferent component vertical is diferent, do it"**, then asked to **redesign** it because the rail spine, node rail and chevron were **"not good and extra"** in Theme Designer.

## What changed

| File | Change |
| --- | --- |
| `packages/ui/src/vertical-tabs.tsx` | New standalone `VerticalTabs`, `VerticalTabsList`, `VerticalTabsTrigger`, `VerticalTabsContent`. It keeps vertical keyboard navigation, `aria-orientation="vertical"`, selection semantics and a single short structural marker. No spine, node rail or trailing chevron. |
| `packages/ui/src/tabs.tsx` | Reverted the rejected `orientation`/`data-tabs-orientation` global override. Horizontal `Tabs` no longer emits vertical-only markup. |
| `packages/ui/src/styles/tokens.css` | Replaced `.tabs[data-orientation="vertical"]` rules with dedicated `.vertical-tabs` styles: compact 14rem list, selected row shape + 3px marker, scalable switch track/thumb. |
| `packages/ui/src/form.tsx` | `Switch` now exposes `data-state` and uses a proportional thumb driven by `--switch-width` / `--switch-height` instead of fixed pixel offsets. |
| `apps/web/src/lib/theme/componentRegistry.ts` | Registered `verticalTabs` as its own navigation component with dedicated `--vertical-tabs-*` tokens. All pixel-based numeric controls are normalized to a **0–99 px** range. |
| `apps/web/src/components/settings/ThemeDesignerStudio.tsx` | Category navigation uses separate horizontal `Tabs` or `VerticalTabs` instances with a discoverable toggle. Studio panels are height-capped and all eleven categories start expanded so controls remain discoverable. |
| `apps/web/src/components/pos/MenuBrowser.tsx`, `PosMenuGrid.tsx` | POS category rails now use the dedicated `VerticalTabs` at `>=1024px` and horizontal `Tabs` below that. |
| Tests / QA | `verticalTabsStructure.test.tsx`, `switchComponent.test.tsx`, `themeComponentTokens.test.ts`, `qa/vertical-tabs/verify.mjs`, `qa/vertical-tabs/verify-studio.mjs`. |

## Structural cues

- **Compact list:** fixed width `min(100%, 14rem)`, capped height with internal scrolling.
- **Selected row:** filled surface, border, bolder label and one 3px marker on the leading edge.
- **No extra ornament:** no continuous spine, no dot rail, no chevron.
- **Themeable:** dedicated `--vertical-tabs-*` variables are applied by the existing theme store; no second theme engine.
- **Accessibility:** real `role="tablist"` with `aria-orientation="vertical"`, `aria-selected`, `aria-controls`, arrow/Home/End keyboard handling and auto-scroll to the selected row.

## Verification

### Automated

```text
corepack yarn --cwd packages/ui typecheck        exit=0
corepack yarn --cwd apps/web typecheck           exit=0
corepack yarn --cwd apps/web lint                exit=0
focused web tests                               6 files / 39 tests passed
```

### Browser geometry / computed CSS

Command: `node qa/vertical-tabs/verify-studio.mjs`

- 8 widths (320–1920) × light/dark = 16 captures.
- Studio section height dropped from **1509px** to **852.7px** at desktop widths and **1575.6px** at 320px with no horizontal overflow.
- Vertical category list measured **224×238px** at >=375px and **212×238px** at 320px; selected marker opacity `1`, extra ornaments `0`.
- Switch preview exposes `data-state` and a single proportional thumb.
- Screenshots: `qa/vertical-tabs/evidence/studio/screenshots/studio-w{width}-{theme}.png`.
- Machine summary: `qa/vertical-tabs/evidence/studio/summary.json`.

No human visual approval is claimed for the supplied reference image; verification is structural, geometric and computed-CSS based.
