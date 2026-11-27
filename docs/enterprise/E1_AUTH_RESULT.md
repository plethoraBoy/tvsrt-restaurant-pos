# E1 — Authentication & Security Result

Agent: **E1 (Authentication & Security)**  
Scope: `restaurant-pos/backend/src/nest/auth/**`, `backend/src/nest/users/**`, `backend/src/nest/roles/**`, `backend/src/middleware/auth.ts`, `backend/src/routes/auth.ts`, `backend/src/routes/users.ts`, `apps/web/src/app/[locale]/login/**`, new `apps/web/src/components/auth/**`, auth/login tests, and this report.  
Authoritative plan: `docs/enterprise/IMPLEMENTATION_PLAN.md` (`IMPLEMENTATION_PPN.md` is absent).  
Live services were **not stopped**; probes targeted `http://127.0.0.1:4000` and the running web dev server at `http://127.0.0.1:3000`.

## 1. Problems found and fixed

### Backend / API

| Problem | Fix |
| --- | --- |
| Login errors could distinguish unknown accounts, disabled accounts, and bad passwords through timing/status/message differences. | Both Nest and Express login paths now use one generic credential failure (`The email or password is incorrect.`), a dummy bcrypt comparison for unknown/inactive users, and active/`deletedAt` checks before issuing tokens. |
| Missing/invalid body shapes could reach deeper auth code or leak validation internals. | Nest login controller validates `identifier`/`email`/`password` types before service calls; Express login validates identifier and password length. Controlled responses are `400` for malformed input, `401` for bad credentials, `429` for lockout. |
| Malformed bcrypt hashes from stale data could throw during `compare`. | Both login paths catch comparison errors and treat them as failed credentials. |
| Audit writes could convert a controlled `401`/`429` into an unhandled `500`. | Audit calls are wrapped so persistence failures are logged internally and never change the auth response. |
| Unexpected credential-store faults (e.g. Prisma timeout) could escape as `500`. | Nest login catches unexpected store errors, rolls back the partially created refresh-token family, writes `LOGIN_ERROR` best-effort, and returns generic `401`. Express login is wrapped by `controlledAuthRoute`. |
| Per-account/IP brute-force protection was absent. | Added process-local throttling with generic `429` after 5 account failures / 100 IP failures in a 15-minute window. Lockout state is deliberately process-local because the Prisma schema has no lockout columns. |
| Refresh token reuse and logout did not have consistent audit/invalidation semantics in both stacks. | Persisted rotating refresh families, SHA-256 token hashes, reuse revocation, logout revocation, and `LOGIN`/`LOGIN_FAILED`/`LOGIN_BLOCKED`/`LOGOUT`/`REFRESH_*` audit events are now consistent. |
| Express RBAC guards and user/shift/role/shift/attendance endpoints needed independent authorization, not role-name bypass. | `middleware/auth.ts` checks active/deleted users and uses effective permissions; `routes/users.ts` applies permission guards, public-user whitelists, and branch-scoped sanitization. |
| Role/permission changes could remain stale in client state. | Confirmed existing `/api/auth/me` refresh in `(app)/layout.tsx` still updates effective permissions; login now also lands only on a permission-authorized route. |

### Web login / session

| Problem | Fix |
| --- | --- |
| Successful login always redirected to `/`, even for roles without `dashboard.view`. | Added `resolveLandingRoute()` in `apps/web/src/components/auth/session.ts`; it prefers role-appropriate routes but verifies effective permissions first. A user with no authorized landing route is signed out server-side and shown a generic error. |
| No remember-me control. | Added a persisted `skyview.rememberMe` preference, longer idle/warning windows when selected, and a checkbox on the login form. Tokens remain in `localStorage` (see residual gaps). |
| `5xx` responses could surface raw server text. | `apiError()` now maps `>= 500` to `auth.serverError`; all other credential failures stay on the generic `auth.invalid` fallback. |
| No reusable server-side logout, cache clear, or realtime disconnect. | Added `performLogout()` / `revokeRefreshToken()` in `apps/web/src/components/auth/logout.ts`: revokes the refresh family with a 5s timeout, disconnects the socket, clears auth state, and optionally clears a React Query cache. Failure to revoke never blocks local cleanup. |
| No reusable session warning/automatic logout timer. | Added `useSessionGuard()` in `apps/web/src/components/auth/useSessionGuard.ts`; it watches idle time and the refresh JWT deadline, emits warning/expired callbacks, and cannot produce an unhandled rejection. |

### Integration note from Agent 3/4: `tests/api.test.ts > Auth > rejects bad password`

The fixture used `password: "wrong"` (5 characters). Current contract is intentionally split:

- malformed password (`< 8` characters) → controlled `400`;
- well-formed but incorrect password → generic `401`.

Exact change: the fixture now sends `password: "wrong-password"` and asserts the generic `The email or password is incorrect.` message. A second test was added to assert that the short password returns `400` with a generic, non-account-revealing message. No credential check was weakened.

## 2. Files modified

Backend:

- `backend/src/nest/auth/auth.service.ts`
- `backend/src/nest/auth/auth.controller.ts`
- `backend/src/middleware/auth.ts`
- `backend/src/routes/auth.ts`
- `backend/src/routes/users.ts`
- `backend/tests/e1-auth-security.test.ts` (new)
- `backend/tests/api.test.ts` (auth fixture/contract only)

Web:

- `apps/web/src/app/[locale]/login/page.tsx` (targeted E1 edits only; shared file also contains other agents’ brand changes)
- `apps/web/src/components/auth/session.ts` (new)
- `apps/web/src/components/auth/logout.ts` (new)
- `apps/web/src/components/auth/useSessionGuard.ts` (new)
- `apps/web/tests/auth/loginSecurity.test.ts` (new)

Evidence artifacts:

- `docs/enterprise/evidence/login-*.png`
- `docs/enterprise/evidence/login-375-invalid.png`
- `docs/enterprise/evidence/browser-report.json`

Not edited: `AppLayout.tsx`, `(app)/layout.tsx`, `authStore.ts`, `lib/api.ts`, `lib/socket.ts`, locale files, Prisma schema, settings/theme files, POS/inventory/theme files.

## 3. Test commands and exact outputs

### Backend

```
yarn workspace @restaurant-pos/backend typecheck
BACKEND_TYPECHECK_OK
```

```
yarn workspace @restaurant-pos/backend test tests/api.test.ts tests/e1-auth-security.test.ts
 Test Files  2 passed (2)
      Tests  16 passed (16)
   Duration  6.81s
```

```
yarn workspace @restaurant-pos/backend test
 Test Files  41 passed (41)
      Tests  258 passed (258)
   Start at  11:34:46
   Duration  45.08s (transform 982ms, setup 0ms, collect 24.37s, tests 13.29s, environment 5ms, prepare 2.61s)
```

An intermediate full-suite rerun hit a transient environment lock (`EPERM ... backend/prisma/test.db`); the subsequent rerun above completed with all 258 tests passing. No auth test failed in that final run.

### Web

```
yarn workspace @restaurant-pos/web test tests/auth/apiSession.test.ts tests/auth/loginSecurity.test.ts
 Test Files  2 passed (2)
      Tests  11 passed (11)
   Duration  1.21s
```

```
yarn workspace @restaurant-pos/web typecheck
src/components/pos/e2-pos-business.test.tsx(117,8): error TS2741:
  Property 'onCategoryChange' is missing in type ... but required in type 'PosMenuGridProps'.
```

This web typecheck failure is in an unrelated E2 POS test file added outside E1 ownership. All E1 auth files compile under the focused test build and lint clean.

### Lint — final status

```
yarn lint
✖ 1 problem (0 errors, 1 warning)
apps/mobile/src/hooks/useSyncEngine.ts  25:9  warning  'operations' is assigned a value but never used
Done in 14s 487ms
```

The two whole-workspace lint errors previously reported in `login/page.tsx` and `useSessionGuard.ts` are **resolved**. Final workspace lint has **0 errors**; the only warning is outside E1 ownership.

## 4. API evidence (`http://127.0.0.1:4000`)

| Probe | Result |
| --- | --- |
| `GET /health` | `200`, `{ "status": "ok" }` |
| Valid admin login | `200`, role `Super Admin`, 64 effective permissions, token pair issued |
| `GET /api/auth/me` with token | `200`, user includes role/permissions/branch fields |
| `GET /api/auth/me` without token | `401`, `Please sign in to continue.` |
| Malformed/short password | `400`, validation message via `code: validationFailed` |
| Wrong password | `401`, `The email or password is incorrect.` |
| Unknown identifier | `401`, same generic message |
| Lockout sequence for a unique unknown identifier | `401, 401, 401, 401, 401, 429` |
| Cashier token → `GET /api/users/roles` | `403`, `You do not have permission to do that.` |
| Refresh rotation | `200`, new token issued |
| Reuse of rotated refresh token | `401`, `Your session has expired. Please sign in again.` |
| Logout → refresh with old token | logout `200`; refresh `401` |
| 6 malformed body shapes | all `400` |
| 20 concurrent valid logins | all `200` |
| `GET /api/settings/theme-config?scope=global` with token | `200` (E4 fix confirmed; outside E1 scope) |
| Backend dev log | `0` bytes; no `500`/unhandled-promise/login error lines |

Conclusion on the reported transient `POST /api/auth/login` `500`: **not reproducible** in final probing. Defensive fixes (audit wrappers, credential-store catch, malformed-hash handling, typed body validation, controlled route wrapper, generic `429`) remove the plausible auth-owned paths to a `500`. The intermittent theme `503` was also not reproduced after E4’s migration; that endpoint is outside E1 ownership.

## 5. Browser evidence

Captured with headless Playwright against `http://127.0.0.1:3000/en/login` at **320, 375, 430, 768, 1024, 1366, 1440, 1920** px. Full-page screenshots and `browser-report.json` are in `docs/enterprise/evidence/`.

- Horizontal overflow: **false at every width**.
- `pageerror`: **0 at every width**.
- Console: 0–1 error per capture. The intermittent error is a React hydration warning caused by an externally injected `style="caret-color: transparent"` on form inputs (no source match in the repository); it is not an E1 redirect/session error. The only other console error is the expected `401` resource log from the deliberate invalid-login interaction.
- Computed styles: checkbox `display: block`, `font-size: 12px`; password input `type=password`, `font-size: 14px`; submit button `display: inline-flex`, `font-size: 14px`, white text.
- Interaction at 375 px:
  - invalid login → one `401`;
  - rendered alert: `Email, username, or password is incorrect.`;
  - show/hide password toggle: `password` → `text`;
  - remember-me checkbox checked and `localStorage["skyview.rememberMe"] === "true"`.

No human visual approval has been claimed.

## 6. Feature status

| Requirement | Status |
| --- | --- |
| Login/logout, validation, show/hide password, remember me | Implemented |
| Forgot/reset password flow | Existing flow retained; generic error mapping applied |
| Loading / invalid / disabled / locked / expired states | Backend statuses and generic messages implemented; UI warning/automatic logout helper provided, shell integration pending |
| Non-revealing errors | Implemented in both auth stacks |
| Server-side credential checks, account status, branch/org scope | Implemented |
| Effective role/permissions from existing tables/helpers | Implemented |
| Rate limiting/lockout | Implemented (process-local; see residual gaps) |
| Hashing and audit events | Implemented/hardened |
| Refresh rotation, reuse revocation, logout invalidation | Implemented |
| Role-appropriate authorized redirect | Implemented via permission-checked landing resolver |
| Protected API access and unauthorized access blocks | Verified (`401`/`403`) |
| Protected-page/back-button leakage | Existing `(app)/layout.tsx` client guard blocks unauthenticated render; final logout wiring still needs Agent 2 integration |
| Server-side logout, cache clear, realtime disconnect | Helper implemented and unit-tested; AppLayout integration pending |
| Session expiry warning and automatic logout | Helper implemented and unit-tested; app-shell integration pending |

## 7. Remaining defects / gaps with owners

| Gap | Owner | Notes |
| --- | --- | --- |
| `AppLayout.handleLogout()` still calls only `logout()` + `router.replace("/login")`; it does not call `performLogout()`. | Agent 2 (app shell) | One-line integration is required for server-side refresh revocation, socket disconnect, and query-cache clear. E1 cannot edit that file. |
| `useSessionGuard()` is not mounted in the authenticated app shell. | Agent 2 | Mount once in `(app)/layout.tsx` and wire the warning/expired callbacks. |
| Back-button/history leakage after logout is only mitigated by the existing client guard, not hardened with history replacement/server-side page auth. | Agent 2 | Use `router.replace` semantics consistently; consider a server-enforced protected layout. |
| Tokens remain in `localStorage`; XSS can steal them. | Security / platform owner | Deliberately preserved per E1 constraint. Migrate to HttpOnly secure cookies only as an approved architecture change. |
| Refresh rotation currently extends the refresh JWT deadline; no absolute family deadline. | Agent 4 (Prisma/schema) + E1 | Needs persisted lockout/absolute-family columns outside E1 ownership. |
| Lockout counters are process-local and reset on restart or across instances. | Agent 4 / infrastructure | Persisted counters required for multi-instance production. |
| Intermittent proxy `503` on theme endpoints / earlier login `500`. | Agent 7 / QA | Auth-owned causes were removed and final probes are clean; final QA recheck still required. |
| React hydration warning from injected `caret-color` style. | QA / browser environment | No application source match; recheck in a clean browser profile. |
| Web typecheck fails in unrelated `src/components/pos/e2-pos-business.test.tsx`. | Agent 2 (E2) | Missing `onCategoryChange` prop; outside E1 scope. |
