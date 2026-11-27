// Verifies that a newly added POS line is fully visible and that the save /
// save-and-print action bar is reachable at all required responsive widths.
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const OUT = "qa/pos-redesign/evidence/cart-actions";
mkdirSync(OUT, { recursive: true });
const WIDTHS = [320, 375, 430, 768, 1024, 1366, 1440, 1920];
const BASE = process.env.QA_BASE_URL || "http://127.0.0.1:3000";

const measure = () => {
  const cart = document.querySelector('aside[aria-label="Current order"]');
  const region = document.querySelector('[role="region"][aria-label="Current order"]');
  const firstLine = region?.querySelector("article");
  const rect = (element) => {
    if (!element) return null;
    const box = element.getBoundingClientRect();
    return { top: box.top, bottom: box.bottom, height: box.height, width: box.width };
  };
  const cartRect = rect(cart);
  const regionRect = rect(region);
  const lineRect = rect(firstLine);
  const actionButtons = [...document.querySelectorAll("button")].filter((button) =>
    /place order|save order|save & print|save and print|clear cart|print kot|print receipt/i.test(
      button.textContent ?? "",
    ),
  );
  const actions = actionButtons.map((button) => {
    const box = button.getBoundingClientRect();
    return {
      label: (button.textContent ?? "").replace(/\s+/g, " ").trim(),
      top: box.top,
      bottom: box.bottom,
      enabled: !button.disabled,
      withinCart: Boolean(
        cartRect && box.top >= cartRect.top - 2 && box.bottom <= cartRect.bottom + 2,
      ),
      withinViewport: box.top >= -2 && box.bottom <= window.innerHeight + 2,
    };
  });
  return {
    cart: cartRect,
    region: regionRect,
    firstLine: lineRect,
    lineFullyInRegion: Boolean(
      lineRect && regionRect &&
        lineRect.top >= regionRect.top - 1 && lineRect.bottom <= regionRect.bottom + 1,
    ),
    cartLines: region?.querySelectorAll("article").length ?? 0,
    actions,
    printSubmenu: Boolean(document.querySelector('[data-testid="pos-print-submenu"]')),
    horizontalOverflow: document.documentElement.scrollWidth - window.innerWidth,
  };
};

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "en-US" });
const page = await context.newPage();
const consoleErrors = [];
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
page.on("pageerror", (error) => consoleErrors.push(error.message));
const results = [];

async function clearCart() {
  const clear = page.locator('button:has-text("Clear cart"):visible').first();
  if (!(await clear.count()) || !(await clear.isEnabled())) return;
  await clear.click();
  const dialog = page.getByRole("dialog");
  if (await dialog.count()) {
    await dialog.getByRole("button", { name: "Clear cart" }).click();
    await dialog.waitFor({ state: "hidden" });
  }
  await page.waitForTimeout(150);
}

async function showMenu() {
  const allItems = page.locator('button[aria-label="All items"]:visible');
  if (await allItems.count()) await allItems.first().click();
}

async function runCase(mode, width, touch) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`${BASE}/en/pos`, { waitUntil: "domcontentloaded" });
  if (touch) {
    const toggle = page.locator('button[aria-label="Touch layout"]:visible, button[aria-label="Standard layout"]:visible');
    await toggle.first().waitFor({ state: "visible", timeout: 20000 });
    if ((await toggle.first().getAttribute("aria-pressed")) !== "true") await toggle.first().click();
  }
  await clearCart();
  await showMenu();
  const tile = page.locator('.pos-tile[data-pos-action="quick-add"]:not([disabled])').first();
  await tile.waitFor({ state: "visible", timeout: 20000 });
  await tile.click();
  await page.waitForTimeout(400);
  const measured = await page.evaluate(measure);
  await page.screenshot({ path: `${OUT}/${mode}-${width}.png`, fullPage: false });
  results.push({ mode, width, ...measured });
}

try {
  await page.goto(`${BASE}/en/login`, { waitUntil: "domcontentloaded" });
  await page.locator('input[name="identifier"], input[name="email"], input[type="email"]').first().fill("admin@pos.com");
  await page.locator('input[type="password"]').first().fill("password123");
  await page.locator('button[type="submit"]').first().click();
  await page.waitForFunction(() => !location.pathname.includes("/login"), undefined, { timeout: 30000 });

  for (const width of WIDTHS) await runCase("standard", width, false);
  for (const width of [375, 1440]) await runCase("touch", width, true);
} finally {
  await context.close();
  await browser.close();
}

const PRIMARY_ACTIONS = ["Place order", "Save order", "Save & print", "Clear cart"];
const checks = results.map((result) => {
  const primary = result.actions.filter((action) =>
    PRIMARY_ACTIONS.some((label) => action.label.startsWith(label)),
  );
  return {
    key: `${result.mode}-${result.width}`,
    passed:
      result.cartLines === 1 &&
      result.lineFullyInRegion &&
      result.printSubmenu &&
      result.horizontalOverflow <= 0 &&
      primary.length === PRIMARY_ACTIONS.length &&
      primary.every((action) => action.enabled && action.withinCart && action.withinViewport),
  };
});
const report = {
  generatedAt: new Date().toISOString(),
  results,
  checks,
  passed: checks.every((check) => check.passed),
  consoleErrors,
};
writeFileSync(`${OUT}/verify.json`, `${JSON.stringify(report, null, 2)}\n`, "utf8");
console.log(JSON.stringify({
  passed: report.passed,
  failed: checks.filter((check) => !check.passed),
  consoleErrors,
}, null, 2));
if (!report.passed) process.exitCode = 1;
