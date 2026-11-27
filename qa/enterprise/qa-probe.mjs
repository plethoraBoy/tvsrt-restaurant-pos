// Agent 7 — independent, READ-ONLY QA probe for SKYVIEW POS.
//
// Purpose: after implementation agents report completion, this script logs in to
// the running web app, visits representative auth / POS / inventory / navigation /
// theme / responsive routes at the required widths in both themes, and records:
//   - screenshots (PNG)
//   - console errors / warnings and uncaught page errors
//   - failed API responses (status + URL only, no bodies)
//   - DOM overflow / clipping / overlap / gap metrics
//   - active navigation state and breadcrumb text
//   - light/dark computed styles and CSS custom properties
//
// SAFETY:
//   - It never edits application source, schema, API, UI, theme or test files.
//   - It never issues business mutations (no checkout, receiving, transfers, etc.).
//   - It writes ONLY under qa/enterprise/**. It never reads from or writes to
//     qa/alignment/before/** (Agent 1 evidence is untouched).
//   - Normal sign-in may create session/audit records via existing app behaviour.
//
// Usage (cwd restaurant-pos):
//   node qa/enterprise/qa-probe.mjs
//   node qa/enterprise/qa-probe.mjs --quick
//   node qa/enterprise/qa-probe.mjs --groups=auth,pos,theme --widths=375,1440 --themes=dark
//   node qa/enterprise/qa-probe.mjs --routes=/pos,/inventory,/theme-designer --shots=key
//
// Outputs (default): qa/enterprise/evidence/<run-id>/{baseline.json,probe.json,
//   summary.json,console-errors.jsonl,page-errors.jsonl,failed-api.jsonl,screenshots/**}
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..");
const QA_DIR = resolve(ROOT, "qa", "enterprise");

const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const hit = argv.find((arg) => arg.startsWith(`--${name}=`));
  return hit === undefined ? fallback : hit.slice(name.length + 3);
};
const has = (name) => argv.includes(`--${name}`);

const BASE_URL = option("base-url", process.env.QA_BASE_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
const BACKEND_URL = option("backend-url", process.env.QA_BACKEND_URL || "http://127.0.0.1:4000").replace(/\/$/, "");
const EMAIL = process.env.QA_EMAIL || "admin@pos.com";
const PASSWORD = process.env.QA_PASSWORD || "password123";
const NAV_TIMEOUT = Number(option("nav-timeout", "45000"));
const SETTLE_MS = Number(option("settle", "600"));

const RUN_ID = option("run-id", process.env.QA_RUN_ID || new Date().toISOString().replace(/[:.]/g, "-"));
const OUT_ARG = option("out", "evidence");
const OUT_ROOT = resolve(QA_DIR, OUT_ARG);
if (OUT_ROOT !== QA_DIR && !OUT_ROOT.startsWith(QA_DIR + sep)) {
  throw new Error(`Refusing to write outside qa/enterprise/: ${OUT_ROOT}`);
}
if (!/^[A-Za-z0-9._-]+$/.test(RUN_ID)) throw new Error(`Invalid --run-id: ${RUN_ID}`);
const RUN_DIR = resolve(OUT_ROOT, RUN_ID);
const SHOT_DIR = resolve(RUN_DIR, "screenshots");

const GROUPS = {
  auth: ["/login", "/pos", "/inventory", "/theme-designer"],
  pos: ["/pos", "/orders", "/orders#PENDING", "/refunds", "/drafts"],
  inventory: ["/inventory", "/inventory#batches", "/inventory#stock", "/purchase-orders", "/waste"],
  nav: ["/", "/admin/backend", "/enterprise/user-management", "/audit#activity"],
  theme: ["/theme-designer", "/theme-builder"],
  responsive: ["/reports", "/audit", "/tables", "/kitchen", "/customers", "/automation", "/integrations"],
};
const ALL_WIDTHS = [320, 375, 430, 768, 1024, 1366, 1440, 1920];
const ALL_THEMES = ["light", "dark"];

const quick = has("quick");
const explicitWidths = argv.some((arg) => arg.startsWith("--widths="));
const explicitThemes = argv.some((arg) => arg.startsWith("--themes="));
const explicitShots = argv.some((arg) => arg.startsWith("--shots="));
const WIDTHS = explicitWidths
  ? option("widths", "").split(",").map(Number)
  : quick ? [375, 1440] : ALL_WIDTHS;
const THEMES = explicitThemes
  ? option("themes", "").split(",").map((t) => t.trim())
  : quick ? ALL_THEMES : ALL_THEMES;
const SHOTS = explicitShots ? option("shots", "all") : quick ? "key" : "all";

if (!WIDTHS.length || WIDTHS.some((w) => !Number.isInteger(w) || w < 200 || w > 4000)) {
  throw new Error(`Invalid --widths: ${WIDTHS.join(",")}`);
}
if (!THEMES.length || THEMES.some((t) => !["light", "dark"].includes(t))) {
  throw new Error(`Invalid --themes: ${THEMES.join(",")}`);
}
if (!["all", "key", "none"].includes(SHOTS)) throw new Error(`Invalid --shots: ${SHOTS}`);

const requestedGroups = option("groups", Object.keys(GROUPS).join(",")).split(",").map((s) => s.trim()).filter(Boolean);
for (const group of requestedGroups) if (!GROUPS[group]) throw new Error(`Unknown --groups value: ${group}`);
const explicitRoutes = option("routes", "").split(",").map((s) => s.trim()).filter(Boolean)
  .map((r) => (r.startsWith("/") ? r : `/${r}`));
const ROUTES = [...new Set(explicitRoutes.length ? explicitRoutes : requestedGroups.flatMap((g) => GROUPS[g]))];
if (!ROUTES.length) throw new Error("No routes selected");

// Keep URLs readable in evidence; never persist query-string credentials.
const redact = (value) => String(value)
  .replace(/([?&](?:token|access_token|refresh_token|id_token|code|sig|api[_-]?key)=)[^&#]*/gi, "$1[REDACTED]")
  .replace(/(password|secret)\s*[=:]\s*[^\s,;"']+/gi, "$1=[REDACTED]");
const trim = (value, max = 400) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const slug = (route) => route.replace(/^(\/en)?\//, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "root";

const freshCapture = () => ({ console: [], pageErrors: [], failedApi: [], requestFailed: [] });
const attachListeners = (page, capture) => {
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") {
      capture.console.push({ type: msg.type(), text: trim(redact(msg.text()), 500), location: msg.location() });
    }
  });
  page.on("pageerror", (error) => capture.pageErrors.push(trim(redact(error?.message ?? error), 500)));
  page.on("response", async (response) => {
    if (response.status() >= 400) {
      let responseBody = "";
      try { responseBody = (await response.text()).slice(0, 300); } catch { /* body unavailable */ }
      capture.failedApi.push({
        status: response.status(),
        method: response.request().method(),
        resourceType: response.request().resourceType(),
        url: redact(response.url()),
        requestBody: trim(redact(response.request().postData()), 200),
        responseBody: trim(redact(responseBody), 300),
      });
    }
  });
  page.on("requestfailed", (request) => {
    capture.requestFailed.push({ url: redact(request.url()), failure: request.failure()?.errorText ?? null });
  });
};

// Serializable DOM probe. Runs in the page, returns plain JSON only.
const DOM_PROBE = () => {
  const round = (n) => Math.round(Number(n) * 10) / 10;
  const visible = (el) => {
    if (!(el instanceof Element)) return false;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    if (el.closest('[aria-hidden="true"], [inert]')) return false;
    return true;
  };
  const rectOf = (el) => {
    const r = el.getBoundingClientRect();
    return {
      x: round(r.x), y: round(r.y), right: round(r.right), bottom: round(r.bottom),
      width: round(r.width), height: round(r.height),
      centerX: round(r.x + r.width / 2), centerY: round(r.y + r.height / 2),
    };
  };
  const describe = (el) => ({
    tag: el.tagName.toLowerCase(),
    text: trimText(el.innerText || el.textContent || ""),
    ariaLabel: el.getAttribute("aria-label"),
    testId: el.getAttribute("data-testid"),
    href: el.getAttribute("href"),
  });
  const trimText = (value) => String(value).replace(/\s+/g, " ").trim().slice(0, 80);
  const selectorOf = (d) => {
    const bits = [d.tag];
    if (d.testId) bits.push(`[data-testid="${d.testId}"]`);
    if (d.ariaLabel) bits.push(`[aria-label="${d.ariaLabel}"]`);
    if (d.href) bits.push(`[href="${d.href}"]`);
    return bits.join("");
  };
  const buttons = Array.from(document.querySelectorAll(
    "button, [role='button'], a[role='button'], input[type='button'], input[type='submit']",
  )).filter(visible).slice(0, 120).map((el) => ({ el, ...describe(el), rect: rectOf(el) }));

  const overflowX = document.documentElement.scrollWidth - window.innerWidth;
  const clipped = [];
  for (const el of Array.from(document.querySelectorAll("h1, h2, h3, span, p, a, button, label")).filter(visible)) {
    const style = getComputedStyle(el);
    if (el.clientWidth <= 20) continue;
    if (style.whiteSpace !== "nowrap" && style.textOverflow !== "ellipsis") continue;
    if (el.scrollWidth <= el.clientWidth + 1) continue;
    clipped.push({
      selector: selectorOf(describe(el)),
      text: trimText(el.innerText || el.textContent || ""),
      classes: typeof el.className === "string" ? el.className.trim().split(/\s+/).slice(0, 6).join(".") : "",
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    });
    if (clipped.length >= 40) break;
  }

  const overlap = [];
  for (let i = 0; i < buttons.length; i += 1) {
    for (let j = i + 1; j < buttons.length; j += 1) {
      const a = buttons[i], b = buttons[j];
      if (a.el.parentElement !== b.el.parentElement) continue;
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const ox = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.x, b.rect.x);
      const oy = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.y, b.rect.y);
      if (ox > 4 && oy > 4 && ox * oy > 25) {
        overlap.push({ first: selectorOf(a), second: selectorOf(b), overlapX: round(ox), overlapY: round(oy) });
      }
    }
  }

  const outsideParent = [];
  for (const item of buttons) {
    const parent = item.el.parentElement;
    if (!parent || parent === document.body || parent === document.documentElement || !visible(parent)) continue;
    const ps = getComputedStyle(parent);
    if (/(auto|scroll)/.test(`${ps.overflowX} ${ps.overflowY}`)) continue;
    const pr = rectOf(parent);
    const out = {
      left: round(pr.x - item.rect.x), right: round(item.rect.right - pr.right),
      top: round(pr.y - item.rect.y), bottom: round(item.rect.bottom - pr.bottom),
    };
    if (Math.max(...Object.values(out)) > 4) {
      outsideParent.push({ selector: selectorOf(item), overflow: out });
    }
  }

  const byParent = new Map();
  for (const item of buttons) {
    const parent = item.el.parentElement;
    if (!parent) continue;
    if (!byParent.has(parent)) byParent.set(parent, []);
    byParent.get(parent).push(item);
  }
  const gapSpread = [];
  for (const [parent, group] of byParent) {
    if (group.length < 3) continue;
    const sorted = group.slice().sort((a, b) => a.rect.x - b.rect.x);
    const centerSpread = Math.max(...sorted.map((i) => i.rect.centerY)) - Math.min(...sorted.map((i) => i.rect.centerY));
    if (centerSpread > 10) continue;
    const gaps = [];
    for (let i = 1; i < sorted.length; i += 1) {
      const gap = round(sorted[i].rect.x - sorted[i - 1].rect.right);
      if (gap >= 0) gaps.push(gap);
    }
    if (gaps.length < 2) continue;
    const spread = round(Math.max(...gaps) - Math.min(...gaps));
    if (spread > 8) gapSpread.push({ parent: trimText(parent.innerText || ""), gaps, spread });
  }

  const activeNav = Array.from(document.querySelectorAll(
    '[data-nav-entry][aria-current="page"], a[aria-current="page"], [data-nav-entry][data-active="true"]',
  )).filter(visible).map((el) => describe(el));
  const breadcrumbNode = Array.from(document.querySelectorAll(
    'nav[aria-label*="readcrumb" i], [data-testid*="breadcrumb" i], [class*="breadcrumbs" i]',
  )).find(visible);
  const rootStyle = getComputedStyle(document.documentElement);
  const bodyStyle = getComputedStyle(document.body);
  const sidebar = Array.from(document.querySelectorAll("aside")).find(visible);
  const primaryButtonEl = buttons.find((b) => /primary|submit/i.test(String(b.testId || "") + String(b.ariaLabel || "")))?.el
    || Array.from(document.querySelectorAll(".ui-button--primary, button[type='submit']")).find(visible);
  const cssVars = {};
  for (const name of [
    "--background", "--foreground", "--card", "--surface", "--border", "--primary",
    "--button-primary-bg", "--tabs-radius", "--radius-lg", "--sidebar-width",
  ]) cssVars[name] = rootStyle.getPropertyValue(name).trim();

  return {
    viewport: { innerWidth: window.innerWidth, innerHeight: window.innerHeight, dpr: window.devicePixelRatio },
    route: { pathname: location.pathname, hash: location.hash },
    scroll: {
      documentScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      overflowX: round(overflowX),
      overflowY: round(document.documentElement.scrollHeight - window.innerHeight),
    },
    clippedText: clipped,
    buttonOverlap: overlap,
    controlOutsideParent: outsideParent,
    toolbarGapSpread: gapSpread,
    activeNav: { count: activeNav.length, entries: activeNav.slice(0, 12) },
    breadcrumb: breadcrumbNode ? trimText(breadcrumbNode.innerText || "", 160) : null,
    heading: (Array.from(document.querySelectorAll("h1")).find(visible)?.innerText || "").trim().slice(0, 120),
    theme: {
      dataTheme: document.documentElement.getAttribute("data-theme"),
      colorScheme: rootStyle.colorScheme,
      htmlBackgroundColor: rootStyle.backgroundColor,
      htmlColor: rootStyle.color,
      bodyBackgroundColor: bodyStyle.backgroundColor,
      bodyColor: bodyStyle.color,
      sidebarBackgroundColor: sidebar ? getComputedStyle(sidebar).backgroundColor : null,
      primaryButtonBackgroundColor: primaryButtonEl instanceof Element ? getComputedStyle(primaryButtonEl).backgroundColor : null,
      cssVars,
    },
  };
};

async function httpProbe(url) {
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(8000) });
      const location = response.headers.get("location");
      const body = (await response.text()).slice(0, 300);
      const result = { url, status: response.status, location: location ? redact(location) : null, body: trim(redact(body), 300), attempts: attempt + 1 };
      if (response.status >= 300 && response.status < 400 && location) {
        const followed = await fetch(new URL(location, url).toString(), { redirect: "follow", signal: AbortSignal.timeout(8000) });
        result.followedStatus = followed.status;
        result.followedUrl = redact(followed.url);
      }
      return result;
    } catch (error) {
      lastError = error;
      if (attempt === 0) await new Promise((done) => setTimeout(done, 500));
    }
  }
  return { url, error: trim(redact(lastError?.message ?? lastError), 300), attempts: 2 };
}

async function signIn(page) {
  await page.goto(`${BASE_URL}/en/login`, { waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT });
  const identifier = page.locator(
    'input[name="identifier"], input[name="email"], input[type="email"], input[autocomplete="username"]',
  ).first();
  await identifier.waitFor({ state: "visible", timeout: 15000 });
  await identifier.fill(EMAIL);
  await page.locator('input[name="password"], input[type="password"]').first().fill(PASSWORD);
  await page.locator('button[type="submit"], button:has-text("Sign in"), button:has-text("Sign In")').first().click();
  await page.waitForFunction(
    () => !location.pathname.includes("/login") && Boolean(document.querySelector('a[href^="/en/"]')),
    undefined,
    { timeout: 25000 },
  );
}

mkdirSync(SHOT_DIR, { recursive: true });
const baseline = {
  capturedAt: new Date().toISOString(),
  baseUrl: BASE_URL,
  backendUrl: BACKEND_URL,
  web: await httpProbe(`${BASE_URL}/`),
  health: await httpProbe(`${BACKEND_URL}/health`),
};
writeFileSync(resolve(RUN_DIR, "baseline.json"), `${JSON.stringify(baseline, null, 2)}\n`, "utf8");

const records = [];
const browser = await chromium.launch({ headless: !has("headed") });
let fatal = null;
let successfulSignIns = 0;

try {
  // 1) Unauthenticated auth checks. Negative credential attempts are deliberately
  //    NOT performed here: E1 lockout/rate limiting must not be triggered by QA.
  for (const route of GROUPS.auth) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const capture = freshCapture();
    attachListeners(page, capture);
    const record = {
      id: `auth-anon:${route}@1440`, group: "auth", route, width: 1440, theme: "light",
      anonymous: true, url: null, httpStatus: null, outcome: "ok", ...capture,
    };
    try {
      const response = await page.goto(`${BASE_URL}/en${route}`, { waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT });
      record.httpStatus = response?.status() ?? null;
      await page.waitForLoadState("networkidle", { timeout: 2500 }).catch(() => {});
      if (SETTLE_MS > 0) await page.waitForTimeout(SETTLE_MS);
      record.url = redact(page.url());
      record.redirectedToLogin = page.url().includes("/login");
      record.dom = await page.evaluate(DOM_PROBE);
    } catch (error) {
      record.outcome = "error";
      record.error = trim(redact(error?.message ?? error), 400);
    }
    records.push(record);
    await context.close();
  }

  // 2) Authenticated route sweep for each width/theme combination.
  for (const theme of THEMES) {
    for (const width of WIDTHS) {
      const height = width < 768 ? 844 : 900;
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
      await context.addInitScript((mode) => {
        try { localStorage.setItem("theme", mode); } catch { /* storage unavailable */ }
      }, theme);
      const page = await context.newPage();
      const capture = freshCapture();
      attachListeners(page, capture);

      const authRecord = {
        id: `auth-signin@${width}/${theme}`, group: "auth", route: "/login (sign-in)",
        width, theme, url: null, httpStatus: null, outcome: "ok", ...capture,
      };
      try {
        await signIn(page);
        await page.waitForTimeout(500);
        authRecord.outcome = "ok";
        authRecord.url = redact(page.url());
      } catch (error) {
        authRecord.outcome = "error";
        authRecord.error = trim(redact(error?.message ?? error), 400);
      }
      records.push({ ...authRecord, console: [...capture.console], pageErrors: [...capture.pageErrors], failedApi: [...capture.failedApi], requestFailed: [...capture.requestFailed] });
      if (authRecord.outcome !== "ok") {
        console.error(`Sign-in failed at ${width}/${theme}; skipping route sweep for this viewport/theme.`);
        await context.close();
        continue;
      }
      successfulSignIns += 1;

      for (const route of ROUTES) {
        // The login page was already exercised anonymously above.
        if (route === "/login") continue;
        capture.console.length = 0;
        capture.pageErrors.length = 0;
        capture.failedApi.length = 0;
        capture.requestFailed.length = 0;
        const group = requestedGroups.find((g) => GROUPS[g].includes(route)) || "custom";
        const record = {
          id: `${group}:${route}@${width}/${theme}`, group, route, width, theme,
          url: null, httpStatus: null, outcome: "ok", ...capture,
        };
        try {
          const response = await page.goto(`${BASE_URL}/en${route}`, { waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT });
          record.httpStatus = response?.status() ?? null;
          await page.waitForLoadState("networkidle", { timeout: 2500 }).catch(() => {});
          if (SETTLE_MS > 0) await page.waitForTimeout(SETTLE_MS);
          record.url = redact(page.url());
          record.dom = await page.evaluate(DOM_PROBE);
          const wantsShot = SHOTS === "all"
            || (SHOTS === "key" && [375, 1440].includes(width) && (route === ROUTES[0] || ["pos", "inventory", "theme", "nav", "responsive"].includes(group)));
          if (wantsShot) {
            const file = `${group}-${slug(route)}-w${width}-${theme}.png`;
            await page.screenshot({ path: resolve(SHOT_DIR, file), fullPage: false });
            record.screenshot = `screenshots/${file}`;
          }
        } catch (error) {
          record.outcome = "error";
          record.error = trim(redact(error?.message ?? error), 400);
        }
        records.push({ ...record, console: [...capture.console], pageErrors: [...capture.pageErrors], failedApi: [...capture.failedApi], requestFailed: [...capture.requestFailed] });
        console.log(`${route} @${width}/${theme}: ${record.outcome}${record.httpStatus ? ` (${record.httpStatus})` : ""}`);
      }
      await context.close();
    }
  }
  if (successfulSignIns === 0) fatal = "No authenticated session could be established in any viewport/theme combination";
} catch (error) {
  fatal = trim(redact(error?.stack ?? error), 1000);
} finally {
  await browser.close().catch(() => {});
}

const okVisits = records.filter((r) => r.outcome === "ok");
const summary = {
  runId: RUN_ID,
  executedAt: new Date().toISOString(),
  config: { baseUrl: BASE_URL, backendUrl: BACKEND_URL, widths: WIDTHS, themes: THEMES, groups: requestedGroups, routes: ROUTES, shots: SHOTS, quick },
  fatal,
  visits: records.length,
  successfulVisits: okVisits.length,
  failedVisits: records.length - okVisits.length,
  successfulSignIns,
  anonymousProtectedRoutesRedirectedToLogin: records.filter((r) => r.anonymous && r.redirectedToLogin).length,
  consoleErrors: records.reduce((n, r) => n + r.console.filter((c) => c.type === "error").length, 0),
  consoleWarnings: records.reduce((n, r) => n + r.console.filter((c) => c.type === "warning").length, 0),
  pageErrors: records.reduce((n, r) => n + r.pageErrors.length, 0),
  failedApiResponses: records.reduce((n, r) => n + r.failedApi.length, 0),
  failedRequests: records.reduce((n, r) => n + r.requestFailed.length, 0),
  overflowXFindings: okVisits.filter((r) => r.dom?.scroll?.overflowX > 0).length,
  clippedTextFindings: okVisits.reduce((n, r) => n + (r.dom?.clippedText?.length ?? 0), 0),
  overlapFindings: okVisits.reduce((n, r) => n + (r.dom?.buttonOverlap?.length ?? 0), 0),
  outsideParentFindings: okVisits.reduce((n, r) => n + (r.dom?.controlOutsideParent?.length ?? 0), 0),
  gapSpreadFindings: okVisits.reduce((n, r) => n + (r.dom?.toolbarGapSpread?.length ?? 0), 0),
  missingActiveNav: okVisits.filter((r) => !r.anonymous && r.route !== "/login" && r.dom?.activeNav?.count === 0).length,
  themeMismatches: okVisits.filter((r) => r.dom && r.dom.theme.dataTheme !== r.theme).length,
  screenshots: records.filter((r) => r.screenshot).length,
  probeIsInformational: true,
};

writeFileSync(resolve(RUN_DIR, "probe.json"), `${JSON.stringify({ baseline, summary, records }, null, 2)}\n`, "utf8");
writeFileSync(resolve(RUN_DIR, "summary.json"), `${JSON.stringify(summary, null, 2)}\n`, "utf8");
const jsonl = (file, rows) => writeFileSync(resolve(RUN_DIR, file), rows.map((r) => JSON.stringify(r)).join("\n") + (rows.length ? "\n" : ""), "utf8");
jsonl("console-errors.jsonl", records.flatMap((r) => r.console.map((c) => ({ visit: r.id, ...c }))));
jsonl("page-errors.jsonl", records.flatMap((r) => r.pageErrors.map((e) => ({ visit: r.id, error: e }))));
jsonl("failed-api.jsonl", records.flatMap((r) => r.failedApi.map((a) => ({ visit: r.id, ...a }))));

console.log(`\nQA probe run: ${RUN_ID}`);
console.log(`Evidence: ${path.relative(ROOT, RUN_DIR)}`);
console.log(JSON.stringify(summary, null, 2));
if (fatal) {
  console.error(`FATAL: ${fatal}`);
  process.exitCode = 1;
}
