// Read-only POS Terminal visual/DOM baseline and after capture.
// Usage: node qa/pos-redesign/capture.mjs --phase=before|after
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const phaseArg = process.argv.find((arg) => arg.startsWith("--phase="));
const phase = phaseArg ? phaseArg.split("=")[1] : "before";
const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "evidence", phase);
const SHOTS = resolve(OUT, "screenshots");
mkdirSync(SHOTS, { recursive: true });

const BASE = process.env.QA_BASE_URL || "http://127.0.0.1:3000";
const WIDTHS = [320, 375, 430, 768, 1024, 1366, 1440, 1920];

const PROBE = () => {
  const round = (n) => Math.round(Number(n) * 10) / 10;
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: round(r.x), y: round(r.y), width: round(r.width), height: round(r.height) };
  };
  const text = (el) => el?.textContent?.replace(/\s+/g, " ").trim() ?? null;
  const headings = Array.from(document.querySelectorAll("h1,h2,h3")).map((el) => text(el));
  const menuSection = Array.from(document.querySelectorAll("section")).find(
    (section) => section.getAttribute("aria-label") === "Point of Sale",
  );
  const menuTiles = Array.from(menuSection?.querySelectorAll(".pos-tile") ?? []);
  const cartCard = Array.from(document.querySelectorAll("aside,section")).find(
    (el) => text(el).startsWith("Current order"),
  );
  return {
    width: innerWidth,
    height: innerHeight,
    overflowX: document.documentElement.scrollWidth - innerWidth,
    title: document.title,
    headings,
    h1: text(document.querySelector("h1")),
    main: rect(document.querySelector("main")),
    menuSection: rect(menuSection),
    menuTileCount: menuTiles.length,
    menuTileLabels: menuTiles.slice(0, 8).map((tile) => text(tile)),
    cartCard: rect(cartCard),
    cartText: text(cartCard),
    cartIndicators: Array.from(document.querySelectorAll("[data-testid*='cart'], [aria-label*='cart' i]"))
      .slice(0, 12)
      .map((el) => ({ tag: el.tagName, label: el.getAttribute("aria-label"), testId: el.getAttribute("data-testid"), text: text(el) })),
    statusText: text(document.body).match(/\b(online|offline|connected|disconnected|ready|syncing|synced)\b/gi)?.slice(0, 10) ?? [],
  };
};

const records = [];
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto(`${BASE}/en/login`, { waitUntil: "domcontentloaded" });
  await page.locator('input[name="identifier"], input[name="email"], input[type="email"]').first().fill("admin@pos.com");
  await page.locator('input[type="password"]').first().fill("password123");
  await page.locator('button[type="submit"]').first().click();
  await page.waitForFunction(
    () => !location.pathname.includes("/login") && Boolean(document.querySelector('a[href^="/en/"]')),
    undefined,
    { timeout: 30000 },
  );

  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
    await page.goto(`${BASE}/en/pos`, { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(250);
    const probe = await page.evaluate(PROBE);
    const file = `pos-w${width}.png`;
    await page.screenshot({ path: resolve(SHOTS, file), fullPage: false });
    records.push({ width, ...probe, screenshot: `screenshots/${file}` });
    console.log(
      `${width}: overflow=${probe.overflowX} h1=${JSON.stringify(probe.h1)} menuTiles=${probe.menuTileCount} cart=${JSON.stringify(probe.cartText?.slice(0, 60))} main=${probe.main?.width ?? "n/a"}x${probe.main?.height ?? "n/a"}`,
    );
  }
  writeFileSync(resolve(OUT, "console.json"), `${JSON.stringify({ consoleErrors, pageErrors }, null, 2)}\n`, "utf8");
  await context.close();
} finally {
  await browser.close().catch(() => {});
}

writeFileSync(
  resolve(OUT, "summary.json"),
  `${JSON.stringify({ generatedAt: new Date().toISOString(), phase, records }, null, 2)}\n`,
  "utf8",
);
