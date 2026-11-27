// Theme Designer vertical-tabs, spacing and switch verification.
// Read-only app interactions; writes only under qa/vertical-tabs/evidence/studio.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "evidence/studio");
const SHOTS = resolve(OUT, "screenshots");
mkdirSync(SHOTS, { recursive: true });

const BASE = process.env.QA_BASE_URL || "http://127.0.0.1:3000";
const WIDTHS = [320, 375, 430, 768, 1024, 1366, 1440, 1920];
const THEMES = ["light", "dark"];

const PROBE = () => {
  const round = (n) => Math.round(Number(n) * 10) / 10;
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: round(r.x), y: round(r.y), width: round(r.width), height: round(r.height) };
  };
  const studio = Array.from(document.querySelectorAll("section")).find(
    (section) => section.getAttribute("aria-label") === "Component preview studio",
  );
  const verticalRoots = Array.from(document.querySelectorAll(".vertical-tabs"));
  const vertical = verticalRoots.find(
    (root) => root.querySelectorAll('[role="tab"]').length >= 10,
  );
  const tabs = Array.from(vertical?.querySelectorAll('[role="tab"]') ?? []);
  const selected = tabs.find((tab) => tab.getAttribute("aria-selected") === "true");
  const marker = selected?.querySelector(".vertical-tabs__indicator");
  const sw = document.querySelector('[role="switch"]');
  const thumb = sw?.querySelector(".ui-switch__thumb");
  return {
    width: innerWidth,
    overflowX: document.documentElement.scrollWidth - innerWidth,
    studio: rect(studio),
    verticalFound: Boolean(vertical),
    tabCount: tabs.length,
    list: rect(vertical?.querySelector(".vertical-tabs__list")),
    selected: selected?.textContent?.trim() ?? null,
    selectedRect: rect(selected),
    marker: marker
      ? { ...rect(marker), opacity: getComputedStyle(marker).opacity, width: getComputedStyle(marker).width }
      : null,
    extras: vertical?.querySelectorAll(".vertical-tabs__node, .vertical-tabs__chevron").length ?? 0,
    horizontalRoots: document.querySelectorAll(".tabs").length,
    switch: sw
      ? {
          state: sw.getAttribute("data-state"),
          checked: sw.getAttribute("aria-checked"),
          ...rect(sw),
          thumb: thumb ? { ...rect(thumb), transform: getComputedStyle(thumb).transform } : null,
        }
      : null,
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
      await page.goto(`${BASE}/en/theme-designer`, { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});

      const toggle = page.locator('button.chip[aria-label="Vertical tabs"]');
      if (await toggle.count()) await toggle.click();
      await page.waitForSelector(".vertical-tabs", { timeout: 5000 });

      // Select the Switch component so its redesigned track/thumb is visible.
      const explorer = page.locator('[aria-label="Component explorer"]');
      const switchButton = explorer.getByRole("button", { name: "Switch", exact: true });
      if (await switchButton.count()) await switchButton.click();

      const probe = await page.evaluate(PROBE);
      const file = `studio-w${width}-${theme}.png`;
      await page.screenshot({ path: resolve(SHOTS, file), fullPage: false });
      records.push({ width, theme, ...probe, screenshot: `screenshots/${file}` });
      console.log(
        `${width}/${theme}: studio=${probe.studio?.height ?? "n/a"} list=${probe.list?.width ?? "n/a"}x${probe.list?.height ?? "n/a"} overflow=${probe.overflowX} marker=${probe.marker?.opacity ?? "n/a"} extras=${probe.extras} switch=${probe.switch?.state ?? "n/a"}`,
      );
    }
  }
  await context.close();
} finally {
  await browser.close().catch(() => {});
}

writeFileSync(
  resolve(OUT, "summary.json"),
  `${JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      records,
      allNoOverflow: records.every((record) => record.overflowX <= 0),
      allVerticalFound: records.every((record) => record.verticalFound && record.tabCount >= 10),
      allSimple: records.every((record) => record.extras === 0),
      allMarkersVisible: records.every((record) => record.marker?.opacity === "1"),
      switchFound: records.filter((record) => record.switch).length,
    },
    null,
    2,
  )}\n`,
  "utf8",
);
