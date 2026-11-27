// Lead-owned mechanical browser QA for the 164-item enterprise catalog.
//
// It consumes the QA-owned responsive manifest without editing it, logs in once
// per locale/width/theme/sidebar/role context, visits every catalog route and
// records DOM, overflow, console and network evidence. It never claims a visual
// pass: screenshots require explicit human inspection.
//
// Examples (cwd restaurant-pos):
//   node scripts/enterprise-browser-qa.mjs --widths=390,768,1440 --locales=en,ta
//   node scripts/enterprise-browser-qa.mjs --roles=admin,cashier --max-routes=20 --screenshots=docs/qa/screens --screenshot-limit=12
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:3000";
const PASSWORD = process.env.QA_PASSWORD || "password123";

const ROLES = {
  admin: { email: process.env.QA_EMAIL || "admin@pos.com", expectsFullAccess: true },
  manager: { email: "manager@pos.com", expectsFullAccess: false },
  cashier: { email: "cashier@pos.com", expectsFullAccess: false },
};

const args = process.argv.slice(2);
const option = (name) => args.find((arg) => arg.startsWith(`--${name}=`))?.split("=").slice(1).join("=");
const flag = (name) => args.includes(`--${name}`);
const list = (name, fallback) => {
  const value = option(name);
  if (!value) return fallback;
  const parsed = value.split(",").map((item) => item.trim()).filter(Boolean);
  return parsed.length ? parsed : fallback;
};

const widths = list("widths", [390, 768, 1440]).map(Number).filter(Number.isFinite);
const locales = list("locales", ["en"]);
const roleNames = list("roles", ["admin"]).filter((name) => name in ROLES);
const stateIds = list("states", []);
const routeFilter = option("routes-filter") || "";
const maxRoutes = Number(option("max-routes") ?? 0);
const screenshotDir = option("screenshots") || "";
const screenshotLimit = Number(option("screenshot-limit") ?? 0);
const screenshotKeys = list("screenshot-keys", []);
const screenshotPerContext = Number(option("screenshot-per-context") ?? 0);
const outFile = option("out") || "docs/ENTERPRISE_BROWSER_QA.json";

if (!widths.length || !locales.length || !roleNames.length) {
  console.error("At least one width, locale and supported role is required.");
  process.exit(2);
}

const rawManifest = execFileSync(process.execPath, [path.join(ROOT, "tests/enterprise-responsive.mjs")], {
  cwd: ROOT,
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
});
const manifest = JSON.parse(rawManifest);
const states = stateIds.length
  ? manifest.states.filter((state) => stateIds.includes(state.id))
  : manifest.states;
if (!states.length || !manifest.routes.length) {
  console.error("Responsive manifest produced no states or routes.");
  process.exit(2);
}

// The manifest's `states` array is deliberately summary-only; the serialized
// localStorage fixtures live on `fixtures`.
const storageByState = new Map();
for (const fixture of manifest.fixtures) {
  const stateId = fixture.id.slice(fixture.id.lastIndexOf("@") + 1);
  if (!storageByState.has(stateId)) storageByState.set(stateId, fixture.localStorage);
}

let routes = manifest.routes.slice();
if (routeFilter) routes = routes.filter((route) => route.route.includes(routeFilter));
if (maxRoutes > 0) routes = routes.slice(0, maxRoutes);
const screenshotCandidates = screenshotKeys.length
  ? routes.filter((route) => route.keys.some((key) => screenshotKeys.includes(key)))
  : routes;

function redact(value) {
  return String(value)
    .replace(/(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s"'`]+/gi, "[URL_REDACTED]")
    .replace(/file:[^\s"'`]+/gi, "[FILE_URL_REDACTED]")
    .replace(/(?:password|token|secret|api[_-]?key)\s*[=:]\s*[^\s,;"']+/gi, "[REDACTED]");
}

async function launchBrowser() {
  try {
    return await chromium.launch({ channel: "chrome", headless: true });
  } catch {
    return await chromium.launch({ headless: true });
  }
}

async function signIn(page, locale, email) {
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await page.goto(`${BASE_URL}/${locale}/login`, { waitUntil: "domcontentloaded", timeout: 30000 });
      await page.locator('input[name="identifier"]').first().fill(email);
      await page.locator('input[name="password"]').fill(PASSWORD);
      await page.locator('button[type="submit"]').click();
      await page.waitForFunction(
        (activeLocale) =>
          !window.location.pathname.includes("/login") &&
          window.location.pathname.startsWith(`/${activeLocale}`) &&
          Boolean(document.querySelector(`a[href^="/${activeLocale}/"]`)),
        locale,
        { timeout: 25000 },
      );
      return;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new Error("Sign-in did not reach the application shell");
}

async function run() {
  const executedAt = new Date().toISOString();
  if (screenshotDir) mkdirSync(resolve(ROOT, screenshotDir), { recursive: true });
  const browser = await launchBrowser();
  const results = [];
  let screenshotsTaken = 0;
  let contextIndex = 0;

  try {
    for (const locale of locales) {
      for (const width of widths) {
        for (const state of states) {
          for (const roleName of roleNames) {
            const role = ROLES[roleName];
            const activeContextIndex = contextIndex++;
            let contextScreenshots = 0;
            const context = await browser.newContext({
              viewport: { width, height: width < 768 ? 844 : 900 },
              locale,
            });
            await context.addInitScript((storage) => {
              for (const [key, value] of Object.entries(storage ?? {})) window.localStorage.setItem(key, value);
            }, storageByState.get(state.id));

            const page = await context.newPage();
            page.setDefaultTimeout(12000);
            page.setDefaultNavigationTimeout(30000);
            let consoleErrors = [];
            let failedRequests = [];
            page.on("console", (message) => {
              if (message.type() === "error") {
                consoleErrors.push(redact(`${message.text()} @ ${JSON.stringify(message.location())}`));
              }
            });
            page.on("pageerror", (error) => consoleErrors.push(redact(error?.stack ?? error?.message ?? error)));
            page.on("response", (response) => {
              if (response.status() >= 400) failedRequests.push(`${response.status()} ${redact(response.url())}`);
            });
            page.on("requestfailed", (request) => {
              const reason = request.failure()?.errorText || "FAILED";
              if (/ERR_ABORTED|NS_BINDING_ABORTED/i.test(reason)) return;
              failedRequests.push(`${redact(reason)} ${redact(request.url())}`);
            });

            try {
              await signIn(page, locale, role.email);
              await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
            } catch (error) {
              results.push({
                locale,
                width,
                state: state.id,
                role: roleName,
                route: "login",
                error: redact(error?.message ?? error),
                mechanicalPass: false,
                outcome: "SIGN_IN_FAILED",
              });
              await context.close();
              continue;
            }

            for (const route of routes) {
              consoleErrors = [];
              failedRequests = [];
              const result = {
                locale,
                width,
                state: state.id,
                role: roleName,
                key: route.keys[0],
                keys: route.keys,
                route: route.route,
                section: route.sections[0],
                surface: route.surfaces[0],
              };

              try {
                await page.goto(`${BASE_URL}/${locale}${route.route}`, {
                  waitUntil: "domcontentloaded",
                  timeout: 30000,
                });
                await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
                const metrics = await page.evaluate(() => ({
                  title: document.title,
                  h1: document.querySelector("h1")?.innerText?.trim() || null,
                  workspace: Boolean(document.querySelector('[data-testid="enterprise-workspace"]')),
                  scrollWidth: document.documentElement.scrollWidth,
                  innerWidth: window.innerWidth,
                  resolvedTheme: document.documentElement.getAttribute("data-theme"),
                  bodySnippet: (document.body.innerText || "").replace(/\s+/g, " ").trim().slice(0, 240),
                }));

                const ignoredFailed = role.expectsFullAccess
                  ? []
                  : failedRequests.filter((entry) => /^(403|404)\s/.test(entry));
                const countedFailed = failedRequests.filter((entry) => !ignoredFailed.includes(entry));
                const denied = /permission|access denied|no permission/i.test(metrics.bodySnippet) && !metrics.workspace;
                const authRedirect = page.url().includes("/login");
                const horizontalOverflow = metrics.scrollWidth - metrics.innerWidth;

                Object.assign(result, {
                  finalUrl: redact(page.url()),
                  ...metrics,
                  horizontalOverflow,
                  denied,
                  authRedirect,
                  consoleErrors,
                  failedRequests: countedFailed,
                  ignoredFailedRequests: ignoredFailed,
                  outcome: authRedirect
                    ? "AUTH_REDIRECT"
                    : denied
                      ? "PERMISSION_DENIED"
                      : metrics.workspace || metrics.h1
                        ? "RENDERED"
                        : "NO_CONTENT",
                  mechanicalPass:
                    !authRedirect &&
                    horizontalOverflow <= 1 &&
                    consoleErrors.length === 0 &&
                    countedFailed.length === 0 &&
                    (metrics.workspace || Boolean(metrics.h1) || denied),
                });

                const screenshotRoute = screenshotCandidates[activeContextIndex % Math.max(screenshotCandidates.length, 1)];
                const screenshotAllowedByContext = screenshotPerContext > 0
                  ? route === screenshotRoute && contextScreenshots < screenshotPerContext
                  : true;
                if (screenshotDir && screenshotsTaken < screenshotLimit && screenshotAllowedByContext) {
                  const file = resolve(
                    ROOT,
                    screenshotDir,
                    `${route.keys[0]}-${locale}-${width}-${state.id}-${roleName}.png`,
                  );
                  await page.screenshot({ path: file, fullPage: false });
                  result.screenshot = path.relative(ROOT, file).replace(/\\/g, "/");
                  screenshotsTaken += 1;
                  contextScreenshots += 1;
                }
              } catch (error) {
                Object.assign(result, {
                  error: redact(error?.message ?? error),
                  outcome: "ERROR",
                  mechanicalPass: false,
                });
              }
              results.push(result);
            }
            await context.close();
          }
        }
      }
    }
  } finally {
    await browser.close();
  }

  const byRole = {};
  for (const roleName of roleNames) {
    const subset = results.filter((result) => result.role === roleName);
    byRole[roleName] = {
      total: subset.length,
      mechanicalPass: subset.filter((result) => result.mechanicalPass === true).length,
      mechanicalFail: subset.filter((result) => result.mechanicalPass === false).length,
      denied: subset.filter((result) => result.outcome === "PERMISSION_DENIED").length,
    };
  }

  const document = {
    schema: "skyview.enterprise.browser-qa/v1",
    baseUrl: BASE_URL,
    executedAt,
    manifest: {
      catalogItemCount: manifest.counts.catalogItems,
      uniqueRoutes: manifest.counts.uniqueRoutes,
      widths,
      locales,
      states: states.map(({ id, theme, sidebar }) => ({ id, theme, sidebar })),
      roles: roleNames,
      routesRequested: routes.length,
      routeFilter: routeFilter || null,
      screenshotKeys,
      screenshotPerContext,
    },
    execution: {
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
      screenshotCount: screenshotsTaken,
      byRole,
    },
    results,
  };

  const target = resolve(ROOT, outFile);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, `${JSON.stringify(document, null, 2)}\n`, "utf8");
  process.stdout.write(`${JSON.stringify(document.execution, null, 2)}\n`);
  process.stdout.write(`Wrote ${target}\n`);
  if (document.execution.mechanicalFail > 0) process.exitCode = 1;
}

await run();
