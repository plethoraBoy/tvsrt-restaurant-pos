# Manual device checklist (for the owner)

Everything below requires a physical Android phone or tablet and is therefore
NOT VERIFIED in the autonomous terminal-only run.

## Pairing and authentication

- [ ] Scan pairing QR and confirm `X-Pairing-Token` is applied.
- [ ] Enter LAN address manually and confirm connection status changes to Online.
- [ ] PIN login with a real user; confirm permissions filter the visible tabs.
- [ ] Rotate the device and confirm the header stays near the top with no blank band.

## Phone workflows

- [ ] Add a product with a single tap; total and cart count update immediately.
- [ ] Open a product with variants/add-ons; required groups are enforced.
- [ ] Change quantity, remove a line, apply a line/bill discount; totals update.
- [ ] Hold a cart, resume it, and confirm the idempotency key survives reload.
- [ ] Place a dine-in order linked to a table; table turns OCCUPIED.
- [ ] Record a CASH payment; confirm change display and authoritative success.
- [ ] Cancel/refund an order with the correct permission.
- [ ] Press Android back from every detail sheet and stack screen.

## Tablet workflows

- [ ] Verify three-pane POS: category rail, product grid, persistent cart pane.
- [ ] Verify master-detail Orders and Tables.
- [ ] Verify dialogs use side-by-side buttons and no stretched phone layout.

## Realtime

- [ ] Place an order on phone A and confirm phone B's order list updates.
- [ ] Advance a kitchen ticket and confirm the corresponding order status updates.
- [ ] Force a disconnect/reconnect and confirm queries refetch without duplicate data.

## Offline

- [ ] Airplane mode → place a cash sale → reconnect → exactly one synced order.
- [ ] Confirm pending count clears and failed/conflict items show a retry/review action.
- [ ] Confirm no token or password is stored outside secure storage.

## Hardware / external systems

- [ ] Haptic feedback on primary actions and keypad (device dependent).
- [ ] `Print via desktop` flow with the desktop bridge running.
- [ ] Bluetooth/thermal printer status (if a printer is ever added; currently not supported on mobile).
- [ ] Barcode scanner with a real scanner and SKU lookup.
- [ ] Measured frame times on a low-end device (no performance numbers were measured here).

## Known blockers to confirm later

- PSP payment methods: no live adapter exists; do not expect CARD/UPI authorization.
- PIN provisioning: no endpoint exists; set `pinHash` through the web/admin flow.
- Receipt PDF/thermal/WhatsApp: backend supports them but mobile intentionally keeps printing on the desktop.
