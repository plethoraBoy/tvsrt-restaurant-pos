// POS Terminal functional probe: add, quantity, customizer, print, sync, mobile.
// Usage: node qa/pos-redesign/functional.mjs --phase=before|after
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const phaseArg = process.argv.find((arg) => arg.startsWith("--phase="));
const phase = phaseArg ? phaseArg.split("=")[1] : "after";
const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "evidence", phase);
mkdirSync(OUT, { recursive: true });
const BASE = process.env.QA_BASE_URL || "http://127.0.0.1:3000";

const snapshot = () => {
  const text = (el) => el?.textContent?.replace(/\s+/g, " ").trim() ?? null;
  const cart = Array.from(document.querySelectorAll("aside,section")).find((el) =>
    text(el).startsWith("Current order"),
  );
  return {
    cartText: text(cart),
    tileCount: document.querySelectorAll(".pos-tile").length,
    lineItems: Array.from(document.querySelectorAll("article,li")).filter((el) =>
      /₹|Increase quantity|Decrease quantity/.test(text(el)),
    ).length,
    toastText: Array.from(document.querySelectorAll('[role="status"], [role="alert"]')).map(text),
    totalText: text(cart)?.match(/₹[\d,.]+/g)?.slice(-3) ?? [],
    syncState: document.querySelector("[data-pos-sync]")?.getAttribute("data-pos-sync") ?? null,
    printerStatus:
      document.querySelector("[data-pos-printer-status]")?.getAttribute("data-pos-printer-status") ?? null,
    printSubmenu: Boolean(document.querySelector('[data-testid="pos-print-submenu"]')),
    printLinks: Array.from(
      document.querySelectorAll('[data-testid="pos-print-submenu"] a[href]'),
    ).map((link) => ({ label: link.textContent.trim(), href: link.getAttribute("href") })),
  };
};

const browser = await chromium.launch({ headless: true });
const result = { phase, generatedAt: new Date().toISOString() };
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(error.message));

  await page.goto(`${BASE}/en/login`, { waitUntil: "domcontentloaded" });
  await page.locator('input[name="identifier"], input[name="email"], input[type="email"]').first().fill("admin@pos.com");
  await page.locator('input[type="password"]').first().fill("password123");
  await page.locator('button[type="submit"]').first().click();
  await page.waitForFunction(() => !location.pathname.includes("/login"), undefined, { timeout: 30000 });
  await page.goto(`${BASE}/en/pos`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".pos-tile", { timeout: 15000 });

  const clear = page.locator('button[aria-label="Clear cart"], button:has-text("Clear cart")');
  if (await clear.count() && await clear.first().isEnabled()) {
    await clear.first().click();
    await page.waitForTimeout(150);
  }
  result.initial = await page.evaluate(snapshot);

  const firstTile = page.locator(".pos-tile").first();
  result.addedItem = (await firstTile.textContent())?.replace(/\s+/g, " ").trim() ?? null;
  await firstTile.click();
  await page.waitForTimeout(250);
  result.afterAdd = await page.evaluate(snapshot);

  const increase = page.locator('button[aria-label="Increase quantity"]').first();
  if (await increase.count()) {
    await increase.click();
    await page.waitForTimeout(200);
    result.afterIncrease = await page.evaluate(snapshot);
  }

  const decrease = page.locator('button[aria-label="Decrease quantity"]').first();
  if (await decrease.count()) {
    await decrease.click();
    await page.waitForTimeout(200);
    result.afterDecrease = await page.evaluate(snapshot);
  }

  // Items with required choices must still open the customizer, not quick-add.
  const biryani = page.locator(".pos-tile").filter({ hasText: /Biryani/i }).first();
  if (await biryani.count()) {
    await biryani.click();
    result.customizer = {
      dialogVisible: await page.getByRole("dialog").isVisible().catch(() => false),
      cartAfterOpen: (await page.evaluate(snapshot)).lineItems,
    };
    await page.keyboard.press("Escape");
  }

  const kot = page.locator('button[aria-label="Print kitchen ticket (KOT)"], button:has-text("Print KOT")');
  result.printControls = {
    kot: await kot.count(),
    receipt: await page.locator('button[aria-label="Print receipt"], button:has-text("Print receipt")').count(),
  };

  // Mobile: adding must reveal the order panel instead of leaving an invisible cart.
  await page.setViewportSize({ width: 375, height: 844 });
  await page.goto(`${BASE}/en/pos`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".pos-tile", { timeout: 15000 });
  const mobileClear = page.locator('button[aria-label="Clear cart"], button:has-text("Clear cart")');
  if (await mobileClear.count() && await mobileClear.first().isVisible() && await mobileClear.first().isEnabled()) {
    await mobileClear.first().click();
  }
  const mobileTile = page.locator(".pos-tile").first();
  await mobileTile.click();
  await page.waitForTimeout(250);
  result.mobileAfterAdd = {
    ...(await page.evaluate(snapshot)),
    cartVisible: await page.locator('aside[aria-label="Current order"]').isVisible().catch(() => false),
    width: 375,
  };

  result.checks = {
    menuTilesRendered: result.initial.tileCount === 9,
    addCreatesLine: result.afterAdd.lineItems === 1,
    totalUpdatesOnAdd: result.afterAdd.totalText.some((value) => value !== "₹0.00"),
    addShowsToast: result.afterAdd.toastText.some((value) => /added to the order/i.test(value ?? "")),
    increaseUpdatesQuantity: (result.afterIncrease?.cartText ?? "").includes("2 x") ||
      (result.afterIncrease?.totalText.at(-1) ?? "") !== (result.afterAdd.totalText.at(-1) ?? ""),
    customizerGuarded: !result.customizer || (result.customizer.dialogVisible && result.customizer.cartAfterOpen === 1),
    printSubmenuPresent: result.afterAdd.printSubmenu,
    printControlsPresent: result.printControls.kot === 1 && result.printControls.receipt === 1,
    printSubmenuLinks:
      result.afterAdd.printLinks.some((link) => link.href?.endsWith("/invoices")) &&
      result.afterAdd.printLinks.some((link) =>
        link.href?.endsWith("/enterprise/device-management"),
      ),
    syncStateReported: ["online", "offline", "syncing", "connecting"].includes(result.afterAdd.syncState),
    mobileCartVisibleAfterAdd: result.mobileAfterAdd.cartVisible && result.mobileAfterAdd.lineItems === 1,
    noConsoleErrors: consoleErrors.length === 0,
  };
  result.passed = Object.values(result.checks).every(Boolean);
  result.consoleErrors = consoleErrors;
  await context.close();
} finally {
  await browser.close().catch(() => {});
}

writeFileSync(resolve(OUT, "functional.json"), `${JSON.stringify(result, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ passed: result.passed, checks: result.checks, afterAdd: result.afterAdd, mobile: result.mobileAfterAdd, consoleErrors: result.consoleErrors }, null, 2));
