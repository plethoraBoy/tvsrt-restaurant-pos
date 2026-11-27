# Agent 5 result — scoped theme persistence & theme-profile contract

Root: `restaurant-pos/`. Date: 2026-11-23.

## 1. What was done

Implemented server-authoritative, scoped theme configuration **on the existing `Setting` table** and **on the existing Settings/Enterprise APIs**. No new table, migration, seed, API family, theme engine, or duplicate profile store was introduced. No business data or pre-existing `Setting` row was deleted or replaced.

### Files changed

| File | Change |
| --- | --- |
| `backend/src/nest/common/write-schemas.ts` | Added only scoped theme-config DTOs: `THEME_CONFIG_SCOPES`, `themeConfigSelectorSchema`, `themeConfigWriteSchema` (+ `ThemeConfigWriteInput`). Zod validates scope identifiers and requires `moduleId` / `pageKey` / `componentId` per scope; optional `expectedVersion` for optimistic concurrency. |
| `backend/src/nest/settings/settings.service.ts` | Added `ThemeConfigScope/Selector/Envelope/Layers/Result`, `THEME_CONFIG_KEY_PREFIX`, `themeConfigKey()`, `SYSTEM_THEME_DEFAULTS`, `mergeThemeConfig()`, `getThemeConfig()`, `writeThemeConfig()`, `resetThemeConfig()`. Existing `list()`/`upsert()` untouched. |
| `backend/src/nest/settings/settings.controller.ts` | Added `GET/PUT/DELETE /settings/theme-config` before `@Put(":key")` so the literal path is not swallowed; existing endpoints and permissions unchanged. |
| `backend/src/nest/settings/settings.module.ts` | **No change needed** — `SettingsService` was already registered and exported. |
| `backend/src/nest/enterprise/enterprise.schemas.ts` | Fixed **only** `themeProfilePayloadSchema`: accepts the web payload `{schema, version:number, config, library}` with zero stripping (`z.looseObject` + JSON-serialisable check), while still accepting the legacy `{version?:string, global?, components?}` token maps and their CSS-colour validation. `enterprise.registry.ts` untouched. |
| `backend/tests/theme-config.test.ts` | **New.** 12 tests that execute real merge/inheritance logic over the real API + seeded SQLite test DB, plus the payload-contract test through the real enterprise API. |
| `apps/web/src/lib/api.ts` | Appended typed theme-config client functions and types (see §4). No restructuring. |
| `apps/web/src/lib/theme/themeProfileApi.ts` | Re-exports the scoped client functions/types; existing profile functions unchanged. |
| `apps/web/src/store/themeBuilderStore.ts` | Single theme engine retained. Added server-first hydration, partial-diff scoped saves serialized through a promise queue, scope selection/save/reset/reload actions, version metadata, and API-failure states. All existing actions, hydration, preview/commit, undo/redo, library/preset flows keep their names/behaviour. |
| `apps/web/tests/theme/themeScopedConfig.test.ts` | **New.** 8 tests for namespaces, server-first hydration, local-edit safety, partial writes, page/component isolation, conflict handling and reset. |

## 2. Storage and API contracts

### Existing primitives reused

- `backend/prisma/schema.prisma:655-659` — `Setting { id, key @unique, value String }`. Every scoped config is one JSON-encoded row; no new table/migration.
- `backend/src/nest/settings/*` — existing controller/service/module, RBAC `settings.view` (read) / `settings.manage` (write/reset), `parseBody()` + zod, `serializeJsonValue()/parseJsonValue()`.
- `backend/src/nest/enterprise/*` + `themeProfiles` descriptor — existing profile resource and CRUD; only its payload zod schema was repaired.

### Key namespaces (exact)

| Scope | Setting key |
| --- | --- |
| global | `theme:global` |
| module | `theme:module:<moduleId>` |
| page | `theme:page:<pageKey>` |
| component | `theme:component:<pageKey>:<componentId>` |

`moduleId` uses section ids (`serviceOperations`, `reportsBi`, …), `pageKey` uses catalog keys (`posTerminal`, `orderManagement`, `inventoryDashboard`, `salesReports`, …), `componentId` uses `componentRegistry.ts` ids (`button`, `card`, …).

### Stored JSON value

```json
{
  "key": "theme:page:posTerminal",
  "scope": "page",
  "value": { "themeName": "POS Page", "components": { "button": { "light": { "radius": 12 } } } },
  "version": 1,
  "updatedAt": "2026-11-23T05:10:57.107Z"
}
```

`value` is a **partial patch** only. `version` increments per write; `updatedAt` is ISO. `null` in a patch deletes a key (used when an override is removed). Legacy plain JSON in a `theme:*` row is accepted as version 0.

### Endpoints

- `GET /api/settings/theme-config?scope=global|module|page|component&moduleId=&pageKey=&componentId=` →
  `200 { effective, layers }`.
  - `effective` = deep merge, priority **COMPONENT → PAGE → MODULE → GLOBAL → SYSTEM DEFAULT** (arrays/primitives replace, objects merge, `null` deletes).
  - `layers` = `{ global, module, page, component }` envelopes (or `null`), `inherited` (merge with the selected scope excluded — the web edit baseline), `sources` (`dot.path -> scope`), `keys` (resolved Setting keys).
  - `400` on invalid/missing scope identifiers; `401/403` via existing guards.
- `PUT /api/settings/theme-config` body `{ scope, moduleId?, pageKey?, componentId?, value, expectedVersion? }` → `200` envelope for **that one row only**. `409` when `expectedVersion` does not match the stored version (missing row = 0). Never merges into global.
- `DELETE /api/settings/theme-config?scope=…&moduleId=&pageKey=&componentId=` → `200 { key, removed }`. Removes only that scope's row.
- Existing `GET /api/settings?key=` and `PUT /api/settings/:key` still work unchanged (the new literal routes are declared first).

### System defaults

`SYSTEM_THEME_DEFAULTS` (backend) guarantees stable top-level fallbacks (`version:2`, `themeName:"Balanced"`, `appearance:"system"`, `density:"comfortable"`, `components:{}`). The web client merges `effective`/`inherited` over the single engine's `DEFAULT_THEME_BUILDER_CONFIG`, and component CSS-variable defaults remain the sole responsibility of `componentRegistry.ts` via `collectResolvedComponentVariables` — so there is still exactly one source of truth for the full default config.

## 3. Web store behaviour

- `hydrate()` still provides instant first paint from the localStorage cache, then **kicks off `hydrateFromServer()`**. The server response replaces the cached config whenever the API answers; if the API has no rows, the cache is kept (no seeding) and the first edit creates the global row.
- If a local edit lands before the server response, the response updates layer metadata/baseline but **does not overwrite** the local edit.
- Every commit path (`update`, Studio component actions, presets, `setColor`, `applyRadiusScale`, reset, undo/redo, `setAutoSave(true)`, `persist`) writes the cache and queues a scoped API save. Saves are serialized so `expectedVersion` is always read fresh; stale writes surface as `themeConfigStatus: "error"` with the local config/cache intact.
- `saveThemeScope(expectedVersion?)` diffs `config` against `scopeBaseline`, so only changed leaves are sent. Switching scope saves pending changes first and refuses to switch if there are unsaved changes while offline.
- New state: `themeScope`, `scopeBaseline`, `scopeMeta`, `serverReady`, `themeConfigStatus`, `themeConfigMessage`, `editRevision`. New actions: `hydrateFromServer`, `setThemeScope`, `saveThemeScope`, `resetThemeScope`, `reloadThemeScope`. New localStorage keys are cache-only: `pos_theme_config_scope_v1`, `pos_theme_config_meta_v1`.

## 4. Exact client signatures for the Designer/Builder agents

From `apps/web/src/lib/api.ts` (also re-exported from `@/lib/theme/themeProfileApi`):

```ts
type ThemeConfigScope = "global" | "module" | "page" | "component";

interface ThemeConfigSelector {
  scope: ThemeConfigScope;
  moduleId?: string;   // scope === "module"
  pageKey?: string;    // scope === "page" | "component"
  componentId?: string;// scope === "component"
}

interface ThemeConfigEnvelope {
  key: string; scope: ThemeConfigScope;
  value: Record<string, unknown>; version: number; updatedAt: string;
}
interface ThemeConfigLayers {
  global: ThemeConfigEnvelope | null;
  module: ThemeConfigEnvelope | null;
  page: ThemeConfigEnvelope | null;
  component: ThemeConfigEnvelope | null;
  inherited: Record<string, unknown>;
  sources: Record<string, string>;
  keys: Record<ThemeConfigScope, string>;
}
interface ThemeConfigResult { effective: Record<string, unknown>; layers: ThemeConfigLayers }
interface ThemeConfigWriteInput extends ThemeConfigSelector {
  value: Record<string, unknown>;   // partial patch; null deletes
  expectedVersion?: number;
}

function themeConfigScopeKey(selector: ThemeConfigSelector): string;
function fetchThemeConfig(selector: ThemeConfigSelector): Promise<ThemeConfigResult>;
function saveThemeConfig(input: ThemeConfigWriteInput): Promise<ThemeConfigEnvelope>;
function resetThemeConfig(selector: ThemeConfigSelector): Promise<{ key: string; removed: boolean }>;
```

Store actions (from `useThemeBuilderStore`):

```ts
hydrateFromServer(force?: boolean): Promise<boolean>;
setThemeScope(selector: ThemeConfigSelector): Promise<boolean>;
saveThemeScope(expectedVersion?: number): Promise<boolean>;
resetThemeScope(): Promise<boolean>;
reloadThemeScope(): Promise<boolean>;
```

Recommended usage: select scope with `setThemeScope(...)`; read `config`/`scopeBaseline` from the store; call `saveThemeScope()` after edits (auto-save already queues it, so UI agents normally only need `setThemeScope` / `resetThemeScope`). Use `reloadThemeScope()` to deliberately discard local edits after a 409.

**Integration note for the Designer/Builder agents:** the default scope is `global`, so every store write today lands in `theme:global`. To make Studio edits page/component-specific, the owning UI must call `setThemeScope({ scope: "component", pageKey, componentId })` (or the `page` variant) before editing that component/page. I do not own those UI files, so this wiring remains with the UI agents.

## 5. Verification — exact commands and outputs

### Typechecks

```
corepack yarn workspace @restaurant-pos/backend typecheck
(no output)                                  # exit 0

corepack yarn workspace @restaurant-pos/web typecheck
(no output)                                  # exit 0
```

### Backend tests (real API, seeded SQLite test DB)

```
corepack yarn workspace @restaurant-pos/backend test
 Test Files  37 passed (37)
      Tests  223 passed (223)
EXIT=0
```

Focused suite: `corepack yarn workspace @restaurant-pos/backend exec vitest run tests/theme-config.test.ts --silent`
```
✓ tests/theme-config.test.ts (12 tests)
Test Files 1 passed (1) | Tests 12 passed (12)
```

The suite actually executes the merge (component > page > module > global > system), page/component isolation, `layers.sources`, module precedence, 409 conflict/version increment, scope reset, zod validation, and persists the full theme-profile payload through `POST/GET /api/enterprise/resources/themeProfiles`.

### Web tests

```
corepack yarn workspace @restaurant-pos/web test tests/theme
 Test Files  6 passed (6)
      Tests  29 passed (29)
```
(5 pre-existing theme files + the new `themeScopedConfig.test.ts`.)

### Live API against http://127.0.0.1:4000

The live backend was started from this worktree; a temporary verification database was created and seeded first:

```
cd backend; $env:DATABASE_URL="file:./verify-agent5.db"
corepack yarn prisma migrate deploy      # 10 migrations applied
corepack yarn tsx prisma/seed.ts         # Seed complete. Login: admin@pos.com / password123
```

The verification script (`node <temp>/agent5-verify.mjs`) logs in as `admin@pos.com / password123` and exercises the real endpoints. Output:

```
PASS  health :: {"status":"ok"}
PASS  login admin@pos.com :: status=200
PASS  baseline effective from system defaults :: "Balanced"
PASS  global save :: {"key":"theme:global","scope":"global","value":{"themeName":"Global","density":"compact","colors":{"light":{"background":"#111111"}}},"version":1,"updatedAt":"2026-11-23T05:10:57.070Z"}
PASS  global read :: "global"
PASS  page save :: {"key":"theme:page:posTerminal","scope":"page","value":{"themeName":"POS Page"},"version":1,...}
PASS  page override applied :: POS Page
PASS  other page unaffected :: Global
PASS  global unchanged by page save
PASS  component save :: {"key":"theme:component:posTerminal:button","scope":"component","value":{"themeName":"Button","components":{"button":{"light":{"radius":17}}}},"version":1,...}
PASS  component > page > global precedence :: {"themeName":"Button","background":"#111111","radius":17,"sources":"component"}
PASS  other component unaffected :: POS Page
PASS  same component on other page unaffected :: Global
PASS  inherited baseline excludes component :: POS Page
PASS  persists after logout/login :: Button
PASS  Setting row stored in generic table :: {"key":"theme:global","value":{...}}
PASS  stale expectedVersion rejected :: status=409
PASS  correct expectedVersion accepted :: {"key":"theme:global",...,"version":2,...}
PASS  reset component scope :: {"key":"theme:component:posTerminal:button","removed":true}
PASS  reset falls back to page :: POS Page
PASS  other scopes still present after reset
PASS  theme profile POST accepts current web payload :: status=201
PASS  theme profile payload fully persisted :: {"schema":"skyview-theme-profile","version":1,"config":{...},"library":{...}}

TOTAL FAILURES: 0
```

All rows/profile created by the live verification were removed through the same API afterwards (`DELETE theme-config` for global + `theme:page:posTerminal`, archive of the single test profile); the temporary database file was deleted. Pre-existing rows were never touched.

## 6. Remaining issues / notes

1. The backend `SYSTEM_THEME_DEFAULTS` is a deliberately small top-level fallback set. The full default object and component CSS-variable defaults remain owned by `themeBuilderStore.ts` / `componentRegistry.ts` (single engine); the web client merges them into `effective`/`inherited`. This avoids duplicating the theme engine on the server.
2. `hydrate()` uses the localStorage cache for the first paint and replaces it with the server response asynchronously (no server read can be synchronous). The server is authoritative; the cache is never the only persistence once the API responds.
3. The pre-existing enterprise archive response stringifies nested arrays in a profile payload (observed on DELETE response); POST/GET preserve the exact payload, which is what the web flow uses. This is outside the `themeProfilePayloadSchema` fix and outside this agent's file ownership.
4. Full web suite currently has 2 failures in `tests/layout/appLayout.test.tsx` and `tests/layout/navigation-config.test.ts` (navigation/breadcrumb, D1/D5) owned by other agents; all theme/persistence tests pass.
5. Desktop inherits the web implementation unchanged; mobile was not restructured and only shares what it already shared.
6. Scope selection is a store action, not a UI change (UI files are owned by other agents). Until a Designer/Builder view calls `setThemeScope`, its edits are saved to `theme:global`. See §4 integration note.

## 7. Summary to parent

Server-authoritative scoped theme configuration is implemented on the existing `Setting` table and existing Settings API, with component → page → module → global → system precedence, per-scope isolation, optimistic concurrency, reset, and localStorage reduced to a cache/offline fallback. The broken `themeProfilePayloadSchema` contract is fixed so the web `{schema, version:number, config, library}` payload is fully persisted. All backend tests (37 files / 223 tests), all 29 theme web tests, both typechecks, and 25 live HTTP checks against port 4000 pass. UI agents should call `setThemeScope()` / `resetThemeScope()` from the store and the typed `fetchThemeConfig` / `saveThemeConfig` / `resetThemeConfig` functions in `@/lib/api` (exact signatures in §4); existing store actions were preserved.
