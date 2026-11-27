# Testing matrix

Run all local checks from `restaurant-pos/` with Yarn 4.18.1 enabled via Corepack.

## Automated by default

```bash
yarn install --immutable
yarn typecheck
yarn test
yarn build
yarn i18n:audit
```

`yarn test` aggregates the shared business-logic, validation, configuration, hardware, receipts,
POS-core, web, desktop, and backend suites. Backend tests share a seeded SQLite database and run with
`fileParallelism: false`; the test DB is recreated by `backend/tests/setup/test-db.ts`.

### Targeted suites

```bash
yarn workspace @restaurant-pos/backend test
yarn workspace @restaurant-pos/web test
yarn workspace @restaurant-pos/desktop test
yarn workspace @restaurant-pos/receipts test
yarn workspace @restaurant-pos/hardware test
yarn workspace @restaurant-pos/pos-core test
```

Backend coverage includes money/GST, permissions, auth rotation, order deduction, cancellation and
refund stock reversal, HTTP-level refund idempotency (Nest and Express), Tampered-key rejection, and
Tamil PDF font embedding. Web coverage includes POS, menu, tables, reports, inventory, KDS, customer/
staff, offline queue, i18n usage, and accessibility/layout behavior.

## Live workflow test

Start the backend, then run:

```bash
POS_E2E_BASE_URL=http://127.0.0.1:4000 yarn test:workflow
```

The test is skipped when `POS_E2E_BASE_URL` is unset. It exercises login → order → kitchen → bill →
payment → inventory → analytics against real database records.

## Browser KDS synchronization

With both web (`:3000`) and backend (`:4000`) running:

```bash
POS_WEB_BASE_URL=http://127.0.0.1:3000 POS_E2E_BASE_URL=http://127.0.0.1:4000 yarn workspace @restaurant-pos/tests test:kds
```

The multi-client test is skipped unless both URLs are set. It requires Playwright browsers to be
installed (`yarn workspace @restaurant-pos/tests exec playwright install chromium` on a fresh machine).

## Security and operations

```bash
AUDIT_LEVEL=high yarn security:audit
yarn backup:db
```

`security:audit` runs the repo audit script with `AUDIT_LEVEL` (default `high`) and fails on findings
at or above that level; set `AUDIT_LEVEL` to change the threshold. `backup:db` creates timestamped
SQLite or PostgreSQL dumps in `backups/`. See `SECURITY.md` for release requirements.

## Platform artifacts

| Target | Command | Host limitation |
| --- | --- | --- |
| Web standalone | `yarn workspace @restaurant-pos/web start` | None |
| Windows installer | `yarn workspace @restaurant-pos/desktop build:win` | Windows host verified |
| macOS installer | `yarn workspace @restaurant-pos/desktop build:mac` | Must run on macOS |
| Linux installer | `yarn workspace @restaurant-pos/desktop build:linux` | Must run on Linux |
| Android bundle | `yarn workspace @restaurant-pos/mobile build` | `expo export` verified |
| EAS APK/AAB/IPA | `yarn workspace @restaurant-pos/mobile build:production` | Requires Expo account and cloud build |
| Device / emulator | Expo Go or native runtime | Not available in this environment |

## Environment-dependent acceptance

The following require external services or hardware and are not claimed by local automated runs:

- PostgreSQL 15+ migration deployment and seed on a real server.
- macOS/Linux desktop installer smoke tests and packaged Windows runtime against a live backend.
- EAS Android/iOS artifacts and physical-device appearance tests.
- Real printer, scanner, cash drawer, customer display, and kitchen printer compatibility.

See `DEVELOPMENT_CHECKLIST.md` for the current verified/unverified status.
