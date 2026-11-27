// Agent 6 targeted alignment probe. Mirrors scripts/ui-alignment-audit.mjs
// PAGE_PROBE geometry for the routes owned by Agent 6. Never writes to
// qa/alignment/before/** (Agent 1 evidence is read-only for this agent).
//
// Usage (cwd restaurant-pos):
//   node qa/alignment/after/agent6/probe.mjs --phase=before
//   node qa/alignment/after/agent6/probe.mjs --phase=after
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = resolve(HERE);
const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:3000";
const EMAIL = process.env.QA_EMAIL || "admin@pos.com";
const PASSWORD = process.env.QA_PASSWORD || "password123";
const args = process.argv.slice(2);
const option = (name, fallback) =>
  args.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=") ?? fallback;
const phase = option("phase", "after");
const theme = option("theme", "light");

// route -> widths that the BEFORE register flagged for that route
const PLAN = [
  { route: "/reports", widths: [320, 375, 430, 768, 1024, 1366, 1440, 1920], shot: 320 },
  { route: "/reports#summary", widths: [320, 375, 430, 768, 1024, 1366, 1440, 1920], shot: 0 },
  { route: "/audit", widths: [320, 375, 430, 768, 1024, 1366, 1440, 1920], shot: 768 },
  { route: "/audit#activity", widths: [430, 768, 1024, 1366, 1440, 1920], shot: 0 },
  { route: "/customers", widths: [320, 375, 768, 1024, 1366], shot: 375 },
  { route: "/automation", widths: [320, 1024], shot: 1024 },
  { route: "/integrations", widths: [320, 375, 1024], shot: 1024 },
  { route: "/tables", widths: [768], shot: 768 },
  { route: "/kitchen", widths: [768], shot: 768 },
];

const PROBE = () => {
  const round = (n) => Math.round(Number(n) * 10) / 10;
  const rectOf = (el) => {
    const r = el.getBoundingClientRect();
    return {
      x: round(r.x), y: round(r.y), right: round(r.right), bottom: round(r.bottom),
      width: round(r.width), height: round(r.height),
      centerX: round(r.x + r.width / 2), centerY: round(r.y + r.height / 2),
    };
  };
  const visible = (el) => {
    if (!(el instanceof Element)) return false;
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    if (el.closest('[aria-hidden="true"], [inert]')) return false;
    return true;
  };
  const describe = (el) => ({
    tag: el.tagName.toLowerCase(),
    id: el.id || null,
    classes: typeof el.className === "string" ? el.className.trim().split(/\s+/).slice(0, 5).join(".") : "",
    text: (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 70),
    ariaLabel: el.getAttribute("aria-label"),
    dataTestId: el.getAttribute("data-testid"),
  });
  const selectorOf = (d) => {
    const bits = [d.tag];
    if (d.id) bits.push(`#${d.id}`);
    if (d.classes) bits.push(`.${d.classes}`);
    if (d.dataTestId) bits.push(`[data-testid="${d.dataTestId}"]`);
    if (d.ariaLabel) bits.push(`[aria-label="${d.ariaLabel}"]`);
    return bits.join("");
  };
  const collect = (selector, limit) =>
    Array.from(document.querySelectorAll(selector)).filter(visible).slice(0, limit)
      .map((el) => ({ ...describe(el), rect: rectOf(el), element: el }));

  const buttons = collect("button, [role='button'], a[role='button'], input[type='button'], input[type='submit']", 90);
  const cards = collect("[class~='card'], [class*=' card-'], [class*='card__'], [data-testid*='card' i]", 80)
    .filter((item) => {
      const cls = item.classes ?? "";
      if (/discard|var\(--card/i.test(cls)) return false;
      if (/(^|\s)sr-only($|\s)/i.test(cls)) return false;
      if (!["div", "section", "article", "li", "main"].includes(item.tag)) return false;
      return item.rect.width * item.rect.height >= 6000;
    });
  const toolbars = collect("[role='toolbar'], [class*='toolbar' i], [data-testid*='toolbar' i]", 25);

  const findings = {};

  // TOOLBAR_CENTER_MISMATCH
  findings.toolbarCenterMismatch = toolbars.map((toolbar) => {
    const controls = buttons.filter((b) => toolbar.element.contains(b.element)).sort((a, b) => a.rect.x - b.rect.x);
    const centers = controls.map((c) => c.rect.centerY);
    return {
      toolbar: selectorOf(toolbar),
      controlCount: controls.length,
      centers,
      spread: centers.length ? round(Math.max(...centers) - Math.min(...centers)) : 0,
      controls: controls.map((c) => ({ selector: selectorOf(c), rect: c.rect })),
    };
  }).filter((t) => t.controlCount >= 2);

  // CONTROL_OUTSIDE_PARENT
  findings.controlOutsideParent = [];
  for (const item of buttons) {
    const el = item.element;
    const parent = el.parentElement;
    if (!parent || parent === document.body || parent === document.documentElement || !visible(parent)) continue;
    const ps = getComputedStyle(parent);
    if (/(auto|scroll)/.test(`${ps.overflowX} ${ps.overflowY}`)) continue;
    const pr = parent.getBoundingClientRect();
    const overflow = {
      left: round(pr.left - item.rect.x), right: round(item.rect.right - pr.right),
      top: round(pr.top - item.rect.y), bottom: round(item.rect.bottom - pr.bottom),
    };
    if (Math.max(...Object.values(overflow)) > 4) {
      findings.controlOutsideParent.push({ selector: selectorOf(item), overflow, control: item.rect, parent: rectOf(parent) });
    }
  }

  // BUTTON_OVERLAP
  findings.buttonOverlap = [];
  for (let i = 0; i < buttons.length; i += 1) {
    for (let j = i + 1; j < buttons.length; j += 1) {
      const a = buttons[i], b = buttons[j];
      if (a.element.parentElement !== b.element.parentElement) continue;
      if (a.element.contains(b.element) || b.element.contains(a.element)) continue;
      const ox = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.x, b.rect.x);
      const oy = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.y, b.rect.y);
      if (ox > 4 && oy > 4 && ox * oy > 25) {
        findings.buttonOverlap.push({ first: selectorOf(a), second: selectorOf(b), overlapX: round(ox), overlapY: round(oy) });
      }
    }
  }

  // CARD_ROW_MISMATCH
  const uniqueCards = cards.filter((c, i) => !cards.some((o, j) => j !== i && o.element !== c.element && o.element.contains(c.element)));
  const rows = [];
  for (const card of uniqueCards) {
    let row = rows.find((cand) => cand.some((m) => {
      const v = Math.min(m.rect.bottom, card.rect.bottom) - Math.max(m.rect.y, card.rect.y);
      return v > Math.min(m.rect.height, card.rect.height) * 0.6;
    }));
    if (!row) { row = []; rows.push(row); }
    row.push(card);
  }
  findings.cardRowMismatch = [];
  for (const row of rows) {
    if (row.length < 2) continue;
    const conflict = row.some((a, i) => row.some((b, j) => i !== j && Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.x, b.rect.x) > 8));
    if (conflict) continue;
    const tops = row.map((c) => c.rect.y), heights = row.map((c) => c.rect.height);
    const topSpread = round(Math.max(...tops) - Math.min(...tops));
    const heightSpread = round(Math.max(...heights) - Math.min(...heights));
    if (topSpread > 6 || heightSpread > 12) {
      findings.cardRowMismatch.push({
        cards: row.map((c) => ({ selector: selectorOf(c), rect: c.rect })),
        topSpread, heightSpread, count: row.length,
      });
    }
  }

  // GAP_INCONSISTENT
  const byParent = new Map();
  for (const b of buttons) {
    const p = b.element.parentElement;
    if (!p) continue;
    if (!byParent.has(p)) byParent.set(p, []);
    byParent.get(p).push(b);
  }
  findings.gapInconsistent = [];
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
    if (spread > 8) findings.gapInconsistent.push({ parent: describe(parent), gaps, spread, controls: sorted.map((c) => selectorOf(c)) });
  }

  // TEXT_CLIPPED for h2/h3/span (customers h2, etc.)
  findings.textClipped = [];
  for (const item of collect("h1, h2, h3, [role='heading'], span, p, a", 180)) {
    const style = getComputedStyle(item.element);
    if (item.element.clientWidth <= 20) continue;
    if (style.whiteSpace !== "nowrap" && style.textOverflow !== "ellipsis") continue;
    if (item.element.scrollWidth <= item.element.clientWidth + 1) continue;
    findings.textClipped.push({ selector: selectorOf(item), scrollWidth: item.element.scrollWidth, clientWidth: item.element.clientWidth });
  }

  return findings;
};

async function signIn(page) {
  await page.goto(`${BASE_URL}/en/login`, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.locator('input[name="identifier"]').first().fill(EMAIL, { timeout: 12000 });
  await page.locator('input[name="password"]').fill(PASSWORD, { timeout: 12000 });
  await page.locator('button[type="submit"]').first().click({ timeout: 12000 });
  await page.waitForFunction(
    () => !location.pathname.includes("/login") && Boolean(document.querySelector('a[href^="/en/"]')),
    undefined, { timeout: 25000 },
  );
}

mkdirSync(OUT_DIR, { recursive: true });
const browser = await chromium.launch({ headless: true });
const result = { phase, theme, executedAt: new Date().toISOString(), baseUrl: BASE_URL, visits: [] };

for (const plan of PLAN) {
  for (const width of plan.widths) {
    const height = width < 768 ? 844 : 900;
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
    await context.addInitScript((mode) => {
      try { localStorage.setItem("theme", mode); } catch { /* storage may be unavailable */ }
    }, theme);
    const page = await context.newPage();
    const visit = { route: plan.route, width, theme, outcome: "ok" };
    try {
      await signIn(page);
      const url = `${BASE_URL}/en${plan.route}`;
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => {});
      visit.findings = await page.evaluate(PROBE);
      if (plan.shot === width) {
        const file = `agent6-${plan.route.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase()}-${width}-${theme}.png`;
        await page.screenshot({ path: path.join(OUT_DIR, file), fullPage: false });
        visit.screenshot = file;
      }
    } catch (error) {
      visit.outcome = "error";
      visit.error = String(error?.message ?? error).slice(0, 400);
    }
    result.visits.push(visit);
    console.log(`${phase} ${plan.route} @${width}: ${visit.outcome}`);
    await context.close();
  }
}

await browser.close();
writeFileSync(path.join(OUT_DIR, `${phase}-measurements${theme === "light" ? "" : `-${theme}`}.json`), JSON.stringify(result, null, 2));
console.log(`Wrote ${phase}-measurements${theme === "light" ? "" : `-${theme}`}.json (${result.visits.length} visits)`);
