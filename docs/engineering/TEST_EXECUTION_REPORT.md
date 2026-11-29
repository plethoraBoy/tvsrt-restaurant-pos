# Test execution report — 2026-11-30

| Command | Result |
|---|---|
| `cargo check --all-targets` | PASS |
| `cargo test --all-targets` | PASS — 16 unit tests |
| `cargo clippy --all-targets -- -D warnings` | PASS |
| `cargo build --release` | PASS |
| `bun run typecheck:web` | PASS |
| `bun run test:web` | PASS — 91 files / 433 tests |
| Local stack `/api/health` | 200 `{"database":true,"status":"ok"}` |
| Live module sweep | 51 GET endpoints, 51 × 2xx |
| Roles HTTP CRUD | GET 200, POST 201, PUT 200, DELETE 204 (temp); DELETE 1000 → 400 with reason |
| Temp CRUD sweep | categories/suppliers/customers/stations: POST+PUT+DELETE 2xx |
| Supabase migrations | 005, 006, 007 applied; no destructive statements |

Evidence logs: `opencode/module-sweep3.log`, `opencode/backend-run.err`,
`opencode/web-live.err` in the local temp directory.

Not executed: Android build (no JDK), Electron hardware printing, browser-authenticated E2E.
