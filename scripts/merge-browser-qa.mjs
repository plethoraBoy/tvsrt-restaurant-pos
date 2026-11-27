// Merges sharded mechanical browser QA evidence into one contract document.
// It refuses to produce a merged pass unless the cross product of catalog
// routes, widths, themes/sidebar states, locales and roles is complete.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const option = (name) => process.argv.slice(2).find((arg) => arg.startsWith(`--${name}=`))?.split("=").slice(1).join("=");
const inputDir = resolve(ROOT, option("input-dir") || "docs/qa");
const outFile = resolve(ROOT, option("out") || "docs/ENTERPRISE_BROWSER_QA.json");
const prefix = option("prefix") || "ENTERPRISE_BROWSER_QA_SHARD_";

const manifest = JSON.parse(
  execFileSync(process.execPath, [path.join(ROOT, "tests/enterprise-responsive.mjs")], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  }),
);

const shardFiles = readdirSync(inputDir)
  .filter((file) => file.startsWith(prefix) && file.endsWith(".json"))
  .sort()
  .map((file) => path.join(inputDir, file));
if (!shardFiles.length) throw new Error(`No shards matching ${prefix}*.json in ${inputDir}`);

const shards = shardFiles.map((file) => JSON.parse(readFileSync(file, "utf8")));
for (const shard of shards) {
  if (shard.execution?.executed !== true) throw new Error(`Shard is not executed: ${shard.sourceFile ?? "unknown"}`);
}
const roles = [...new Set(shards.flatMap((shard) => shard.manifest?.roles ?? []))].sort();
const expectedRoles = ["admin", "cashier", "manager"];
if (JSON.stringify(roles) !== JSON.stringify(expectedRoles)) {
  throw new Error(`Expected roles ${expectedRoles.join(",")}, received ${roles.join(",")}`);
}

const results = shards.flatMap((shard) => shard.results ?? []);
const keyOf = (result) =>
  [result.locale, result.width, result.state, result.role, result.key, result.route].join("|");
const seen = new Set();
for (const result of results) {
  const key = keyOf(result);
  if (seen.has(key)) throw new Error(`Duplicate browser QA result: ${key}`);
  seen.add(key);
}

const expectedKeys = new Set();
for (const route of manifest.routes) {
  for (const width of manifest.widths) {
    for (const locale of manifest.locales) {
      for (const state of manifest.states) {
        for (const role of roles) {
          expectedKeys.add([locale, width, state.id, role, route.keys[0], route.route].join("|"));
        }
      }
    }
  }
}
const missing = [...expectedKeys].filter((key) => !seen.has(key));
const extra = [...seen].filter((key) => !expectedKeys.has(key));
if (missing.length || extra.length) {
  throw new Error(
    `Incomplete browser QA cross product: expected=${expectedKeys.size} received=${results.length} ` +
      `missing=${missing.length} extra=${extra.length} sampleMissing=${missing.slice(0, 5).join(" ; ")} sampleExtra=${extra.slice(0, 5).join(" ; ")}`,
  );
}

const byRole = {};
for (const role of roles) {
  const subset = results.filter((result) => result.role === role);
  byRole[role] = {
    total: subset.length,
    mechanicalPass: subset.filter((result) => result.mechanicalPass === true).length,
    mechanicalFail: subset.filter((result) => result.mechanicalPass === false).length,
    denied: subset.filter((result) => result.outcome === "PERMISSION_DENIED").length,
  };
}

const execution = {
  executed: true,
  status: "EXECUTED_MECHANICAL_NEEDS_VISUAL_REVIEW",
  visualPass: null,
  note: "Mechanical DOM, overflow, console and network evidence only. No visual pass is claimed.",
  total: results.length,
  mechanicalPass: results.filter((result) => result.mechanicalPass === true).length,
  mechanicalFail: results.filter((result) => result.mechanicalPass === false).length,
  consoleErrorCount: results.reduce((sum, result) => sum + (result.consoleErrors?.length ?? 0), 0),
  overflowCount: results.filter((result) => Number(result.horizontalOverflow) > 1).length,
  authRedirectCount: results.filter((result) => result.outcome === "AUTH_REDIRECT").length,
  permissionDeniedCount: results.filter((result) => result.outcome === "PERMISSION_DENIED").length,
  screenshotCount: results.filter((result) => result.screenshot).length,
  byRole,
};

const document = {
  schema: "skyview.enterprise.browser-qa/v1",
  baseUrl: shards[0].baseUrl,
  executedAt: shards.map((shard) => shard.executedAt).sort()[0],
  mergedAt: new Date().toISOString(),
  manifest: {
    catalogItemCount: manifest.counts.catalogItems,
    uniqueRoutes: manifest.counts.uniqueRoutes,
    widths: manifest.widths,
    locales: manifest.locales,
    states: manifest.states.map(({ id, theme, sidebar }) => ({ id, theme, sidebar })),
    roles,
    routesRequested: manifest.routes.length,
    routeFilter: null,
    shards: shards.map((shard, index) => ({
      file: path.basename(shardFiles[index]),
      widths: shard.manifest.widths,
      locales: shard.manifest.locales,
      states: shard.manifest.states,
      roles: shard.manifest.roles,
      total: shard.execution.total,
      mechanicalFail: shard.execution.mechanicalFail,
    })),
  },
  execution,
  results,
};

mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, `${JSON.stringify(document, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify(execution, null, 2)}\n`);
process.stdout.write(`Wrote ${outFile}\n`);
if (execution.mechanicalFail > 0) process.exitCode = 1;
