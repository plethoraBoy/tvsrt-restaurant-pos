# Skyview POS design direction

This file records the visual direction already present in the product. It is the direction used by web, Electron desktop, and Android clients. Do not introduce a second visual system.

Reading this as: an operational restaurant management console for staff on terminals, tablets, and phones, in a calm and dense utilitarian style, dial ENERGY 1 / RHYTHM 1 / MOTION 1.

## Identity

The product is Skyview POS, branded as "Skyview POS / Restaurant OS". The official mark is the chef-figure wordmark in `brand/source/logo-white.svg` and its derived variants. Do not regenerate or approximate the logo.

Brand colors from `brand/brand.config.json`:

- ink `#12333B`: primary brand text and dark surfaces.
- accent `#0E7C86`: the single deliberate accent, used for active state and primary actions.
- icon background `#0B2B33`: dark icon plates.

These are brand colors, not a UI gradient. No gradient, glow, or decorative pattern is part of the identity.

## Palette and tokens

The active UI palette lives in `@restaurant-pos/configuration` (`packages/configuration/src/palette.ts`). CSS custom properties are enumerated in `DESIGN_TOKENS`; concrete light and dark values are in `RESTAURANT_PALETTE`. Do not hardcode hex values in components.

Semantic color roles: background, foreground, card, primary, secondary, muted, accent, destructive, border, input, ring, success, warning, info. Status colors carry meaning, never decoration. Use token roles, not raw brand colors, for status.

Active palette is limited to neutral surfaces, one ink color, one accent, and functional status colors. Do not add a second accent.

## Typography

Use `--font-sans` for UI text and `--font-tamil` for Tamil content. Type sizes are tokenized as micro, caption, and metric. Keep labels short and literal. Do not use uppercase tracked labels or monospace as an aesthetic. Write copy that names the restaurant action: "Send KOT", "Generate bill", "Record payment".

## Space, radius, and controls

Use `--space-page`, `--space-panel`, and `--space-card` for density. Radius uses the `xs` to `xl` token scale. Control height and minimum hit area come from `--theme-control-height` and `--theme-control-min-hit-area`.

Dense tables and POS grids are intentional: staff scan many orders per shift. Do not inflate cards or add whitespace to imitate marketing layouts. Touch targets must stay at least 44 px on mobile and tablet.

## Component rules

- Reuse `@restaurant-pos/ui` primitives and existing app components before adding new ones.
- Every interactive element is a native button or link with a real action, a visible label, hover, active, focus, and disabled states. No clickable `div`.
- Data views provide empty, loading, and error states that name the cause and the next action.
- Tables show columns needed for the operator decision and paginate server-side.
- Dialogs are closable with Escape and return focus to the trigger.
- Do not add a card, badge, icon, or animation that does not carry information.
- Never show fabricated numbers. Every figure comes from a database record or is not shown.

## Motion

MOTION 1. Motion is limited to state changes that need attention: focus, hover, opening a dialog, and sync progress. No loops, no entrance choreography, no parallax. Respect `prefers-reduced-motion: reduce`.

## Responsive behavior

Layouts must work at 360, 390, 430, 768, 1024, 1366, and 1920 px without horizontal overflow or clipped controls. Tables become scrollable labelled regions on narrow screens. The mobile navigation is a bottom bar with safe-area padding; dialogs and toasts stack above it. POS cart actions stay reachable while offline banners and the nav are present.

## Platform differences

- Web: full administration, reports, and POS. Same-origin `/api` rewrite to the configured backend.
- Desktop: dedicated terminal. Keyboard shortcuts, touchscreen targets, local queue, printer and cash drawer bridge. The renderer talks to the backend through the validated IPC client, not direct tokens.
- Android: role-scoped. Waiter and captain screens work on the restaurant LAN; admin and manager screens use mobile internet with explicit authorization. Native controls and NativeWind follow the same tokens.

## Accessibility

WCAG AA contrast is required in both light and dark themes. Keep focus indicators visible. Every form field has a visible label. Icon-only buttons have an accessible name. Tamil and English carry equal weight.

## Reason log

- Calm dials: staff need predictable controls during service, not visual spectacle.
- Teal accent: it is the existing restaurant brand, used only for active state and primary actions.
- Dense tables: the operating target is about 1,000 orders per day, so scanning speed matters.
- Native controls: keyboard, touch, and screen reader operation are part of the job, not decoration.
