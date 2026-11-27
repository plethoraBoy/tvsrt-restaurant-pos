# POS Terminal redesign — defect register

## Before-state evidence

- Captured `qa/pos-redesign/capture.mjs --phase=before` at 320, 375, 430, 768, 1024, 1366, 1440, 1920.
- No horizontal overflow at any width.
- All widths render `Point of Sale`, 9 menu tiles and a `Current order` panel.
- Console/page errors: none.

## After-state evidence

- Captured `qa/pos-redesign/capture.mjs --phase=after` at the same eight widths: 0 horizontal overflow, 9 menu tiles, `Point of Sale` heading and no console/page errors.
- `qa/pos-redesign/functional.mjs --phase=after`: all 12 checks pass, including immediate add, totals, toast, quantity changes, guarded customizer, print submenu, real billing/device submenu links, live sync state and mobile cart reveal.
- `qa/pos-redesign/hardware.mjs --phase=after`: all bridge scenarios pass, including no-bridge, ready/offline statuses, live `onStatus` updates and native KOT/receipt calls.

## Defects

### P0-01 — Menu tile click does not add item to cart

- **Status:** resolved.
- **Before:** clicking the first `.pos-tile` (`Butter Chicken`, ₹320.00) left the cart at `0` and `Grand total ₹0.00`.
- **Cause:** tile click only opened `CustomizationEditor`; no cart mutation occurred until the dialog's **Add item** button was pressed.
- **Fix:** guarded quick add in `PosTerminalEnhanced`. Items with available variants or required add-ons still open the customizer; simple items add one line immediately. The cart panel, toast and mobile order view now update on the same interaction.
- **Evidence:** `qa/pos-redesign/evidence/before/functional.json`, `qa/pos-redesign/evidence/after/functional.json`.

### P1-02 — Printer/billing submenu and connection status incomplete

- **Status:** resolved.
- **Before:** no printer status was rendered and the browser had no hardware bridge; duplicate `Online Online` text appeared in the shell.
- **Fix:** added a `Printing and billing` submenu in the cart with `Print KOT`, `Print receipt`, billing readiness and real printer status. A narrow hardware adapter reads `window.posDesktop.hardware.getStatus()`/`onStatus()`; `ready` renders `Online`, every other real state renders `Offline`, and a missing bridge renders `Not detected` without fabrication. Native printing calls `printKitchenTicket`/`printReceipt` when online; browser print remains the fallback. The same submenu now links to the existing real destinations `/invoices` (billing/receipts, `payments.view`) and `/enterprise/device-management` (printer devices, `settings.manage`), gated by the existing permission hook. No new catalog key, route, duplicate settings screen or backend system was introduced, so the frozen 164-item enterprise catalogue and navigation parity tests remain intact.
- **Evidence:** `qa/pos-redesign/evidence/before/hardware.json`, `qa/pos-redesign/evidence/after/hardware.json` (no-bridge, ready, offline, live event, and both native print calls pass), `qa/pos-redesign/evidence/after/functional.json` (`printSubmenuLinks: true`), `apps/web/src/components/pos/e2-pos-business.test.tsx`.

### P1-03 — Terminology and receipt formatting consistency

- **Status:** resolved.
- **Fix:** consistent `Kitchen ticket (KOT)` and `Customer receipt` wording, branded Sky View KOT header, authoritative backend 80 mm receipt retained, branded native receipt footer, and translated `en`/`ta` strings for print, sync and add feedback.
- **Evidence:** `qa/pos-redesign/evidence/after/functional.json`, QA screenshots and focused web tests.

### P1-04 — Added cart line collapsed and save actions not visible

- **Status:** resolved.
- **Before:** after a quick add, the cart line viewport measured only `24px` at 375/768/1024/1440; `Save order` and `Save & print` did not exist, and the setup controls consumed the cart/line space.
- **Cause:** `PosCartPanel` gave the line region `min-h-0 flex-1` while an oversized lower panel used `max-h-[62%]`, so the line region collapsed. Cart setup controls also lived inside the cart, pushing the line viewport out of view.
- **Fix:** the cart now has a persistent line region (`min-h-[7rem] flex-1`) and a sticky action bar with `Save order` (existing hold flow) and `Save & print` (hold + existing KOT print flow). Order type/table/customer moved into a dedicated `PosOrderSetupCard`: beside Current order at `xl`, directly above it at `lg`, and shown with the cart view on small screens. The menu keeps its full height and scrolls independently.
- **Evidence:** `qa/pos-redesign/evidence/cart-visibility-repro-after.json`, `qa/pos-redesign/evidence/cart-actions/verify.json` (10/10 responsive/touch cases), `qa/pos-redesign/evidence/cart-save-print/verify.json` (save + print functional pass), `qa/pos-redesign/evidence/layout-geometry-probe.log`.

### P1-05 — Browser KOT/receipt fallback opened a blank tab

- **Status:** resolved.
- **Before:** with no hardware bridge, `Save & print` opened a popup titled `""` with empty body; no kitchen ticket was rendered.
- **Cause:** `printTextDocument` used `window.open(..., "noopener,noreferrer")`, which returns `null` in Chromium, so the write path never ran.
- **Fix:** open the print window with a handle, detach `opener` defensively, write a static HTML shell, and insert the ticket text with `textContent`.
- **Evidence:** `qa/pos-redesign/evidence/cart-save-print-verify.log` (popup `KOT draft`, body contains `KOT` and the added item), `qa/pos-redesign/evidence/hardware-after.log`.

### P1-06 — Menu tiles overlapped Held orders at narrow widths

- **Status:** resolved.
- **Before:** at 320–768 the setup card took a full grid row; the menu shrank to 95–238px while tiles overflowed under the Held orders panel, intercepting clicks.
- **Fix:** menu column spans both right-column rows at `lg`; setup sits above the cart and the menu keeps full height. Touch action bar heights are compact so primary actions stay inside the cart viewport.
- **Evidence:** `qa/pos-redesign/evidence/layout-geometry-probe.log`, `qa/pos-redesign/evidence/cart-actions/verify.json`.

## Out of scope / unchanged

- Auth, RBAC, routing, theme engine, database schema, business APIs.
- Mobile/desktop native builds except where shared POS logic requires parity.
