// Structural vertical-tabs verification. Read-only app interactions; writes only
// under qa/vertical-tabs/. Usage: node qa/vertical-tabs/verify.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "evidence");
const SHOTS = resolve(OUT, "screenshots");
mkdirSync(SHOTS, { recursive: true });

const BASE = process.env.QA_BASE_URL || "http://127.0.0.1:3000";
const WIDTHS = [320, 375, 430, 768, 1024, 1366, 1440, 1920];
const THEMES = ["light", "dark"];

const PROBE = () => {
  const round = (n) => Math.round(Number(n) * 10) / 10;
  const vertical = document.querySelector(".vertical-tabs");
  if (!vertical) return { found: false, overflowX: document.documentElement.scrollWidth - window.innerWidth };
  const list = vertical.querySelector(".vertical-tabs__list");
  const tabs = Array.from(vertical.querySelectorAll('[role="tab"]'));
  const selected = tabs.find((tab) => tab.getAttribute("aria-selected") === "true");
  const other = tabs.find((tab) => tab.getAttribute("aria-selected") !== "true");
  const style = (el) => getComputedStyle(el);
  const rect = (el) => {
    const r = el.getBoundingClientRect();
    return { x: round(r.x), y: round(r.y), width: round(r.width), height: round(r.height) };
  };
  const selectedMarker = selected?.querySelector(".vertical-tabs__indicator");
  const otherMarker = other?.querySelector(".vertical-tabs__indicator");
  return {
    found: true,
    theme: document.documentElement.getAttribute("data-theme"),
    tabCount: tabs.length,
    overflowX: document.documentElement.scrollWidth - window.innerWidth,
    list: list ? rect(list) : null,
    selected: selected ? { text: selected.textContent?.trim(), rect: rect(selected) } : null,
    marker: selectedMarker
      ? { rect: rect(selectedMarker), opacity: style(selectedMarker).opacity, width: style(selectedMarker).width }
      : null,
    otherMarkerOpacity: otherMarker ? style(otherMarker).opacity : null,
    markers: vertical.querySelectorAll(".vertical-tabs__indicator").length,
    extras: vertical.querySelectorAll(".vertical-tabs__node, .vertical-tabs__chevron").length,
  };
};

const records = [];
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.goto(`${BASE}/en/login`, { waitUntil: "domcontentloaded" });
  await page.locator('input[name="identifier"], input[name="email"], input[type="email"]').first().fill("admin@pos.com");
  await page.locator('input[type="password"]').first().fill("password123");
  await page.locator('button[type="submit"]').first().click();
  await page.waitForFunction(
    () => !location.pathname.includes("/login") && Boolean(document.querySelector('a[href^="/en/"]')),
    undefined,
    { timeout: 30000 },
  );

  for (const theme of THEMES) {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
      await page.addInitScript((mode) => {
        try { localStorage.setItem("theme", mode); } catch { /* unavailable */ }
      }, theme);
      await page.goto(`${BASE}/en/pos`, { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(400);
      const probe = await page.evaluate(PROBE);
      const file = `vertical-tabs-w${width}-${theme}.png`;
      await page.screenshot({ path: resolve(SHOTS, file), fullPage: false });
      // POS intentionally renders a horizontal category rail below lg; those
      // widths are recorded as horizontal-mode rather than vertical failures.
      const mode = probe.found ? "vertical" : "horizontal";
      records.push({ width, theme, mode, ...probe, screenshot: `screenshots/${file}` });
      console.log(
        `${width}/${theme}: mode=${mode} markers=${probe.markers ?? "n/a"} extras=${probe.extras ?? "n/a"} overflow=${probe.overflowX} marker=${probe.marker?.opacity ?? "n/a"}`,
      );
    }
  }

  // Horizontal tabs must not receive any vertical-only markers.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${BASE}/en/orders`, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
  const horizontal = await page.evaluate(() => {
    const tabs = document.querySelector(".tabs");
    return {
      found: Boolean(tabs),
      markers: tabs?.querySelectorAll(".vertical-tabs__indicator").length ?? 0,
      extras: tabs?.querySelectorAll(".vertical-tabs__node, .vertical-tabs__chevron").length ?? 0,
    };
  });
  writeFileSync(resolve(OUT, "horizontal-check.json"), `${JSON.stringify(horizontal, null, 2)}\n`, "utf8");
  await context.close();
} finally {
  await browser.close().catch(() => {});
}

const verticalRecords = records.filter((record) => record.mode === "vertical");
writeFileSync(
  resolve(OUT, "summary.json"),
  `${JSON.stringify({
    generatedAt: new Date().toISOString(),
    records,
    verticalRecords: verticalRecords.length,
    allVerticalMarkers: verticalRecords.every((record) => record.found && record.markers === record.tabCount),
    allVerticalSimple: verticalRecords.every((record) => record.extras === 0),
    allSelectedMarkersVisible: verticalRecords.every(
      (record) => record.marker?.opacity === "1" && Number(record.otherMarkerOpacity) === 0,
    ),
    allNoOverflow: records.every((record) => record.overflowX <= 0),
  }, null, 2)}\n`,
  "utf8",
);
