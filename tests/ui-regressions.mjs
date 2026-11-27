// Focused regression checks for the reported login, theme, POS navigation and orders defects.
// Run: BASE_URL=http://127.0.0.1:3000 node tests/ui-regressions.mjs [outputDir]
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const OUT = path.resolve(process.argv[2] ?? "docs/audit");
const WIDTHS = [390, 768, 1440];
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
const results = [];

for (const width of WIDTHS) {
  const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, locale: "en-US" });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(error.message));

  const check = (name, ok, detail) => {
    results.push({ width, name, ok, detail });
    if (!ok) console.error(`FAIL ${name} @${width}: ${JSON.stringify(detail)}`);
  };

  try {
    await page.goto(`${BASE}/en/login`, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator('input[name="identifier"]').waitFor();
    await page.waitForTimeout(350);

    const submitBefore = await page.getByRole("button", { name: "Sign in" }).boundingBox();
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForTimeout(350);
    const messages = await page.locator('[role="alert"]').allTextContents();
    const submitAfter = await page.getByRole("button", { name: "Sign in" }).boundingBox();
    check(
      "login.validation",
      messages.some((m) => m.includes("email or username")) && messages.some((m) => m.includes("8 characters")),
      { messages },
    );
    check(
      "login.noLayoutShift",
      Boolean(submitBefore && submitAfter) && Math.abs(submitBefore.y - submitAfter.y) <= 2,
      { before: submitBefore?.y, after: submitAfter?.y },
    );

    const loginToggle = page.locator('button[aria-label="Dark"]').first();
    check("login.themeToggleVisible", await loginToggle.isVisible(), { count: await page.locator('button[aria-label="Dark"]').count() });
    await loginToggle.click();
    await page.waitForTimeout(200);
    const loginTheme = await page.evaluate(() => ({
      attr: document.documentElement.dataset.theme,
      stored: localStorage.getItem("theme"),
    }));
    check("login.themeToggleWorks", loginTheme.attr === "dark" && loginTheme.stored === "dark", loginTheme);

    await page.locator('input[name="identifier"]').fill("admin@pos.com");
    await page.locator('input[name="password"]').fill("password123");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/(en)?\/?$/, { timeout: 30000 });
    await page.waitForTimeout(500);

    // The header toggle is desktop-only; on phones it lives in the account menu.
    if (width < 640) {
      await page.getByRole("button", { name: "Admin User", exact: true }).click();
    }
    const shellToggle = page.locator('button[aria-label="Light"]:visible').first();
    check("shell.themeToggleVisible", await shellToggle.isVisible(), {
      count: await page.locator('button[aria-label="Light"]:visible').count(),
    });
    await shellToggle.click();
    await page.waitForTimeout(200);
    check(
      "shell.themeToggleWorks",
      (await page.evaluate(() => document.documentElement.dataset.theme)) === "light",
      await page.evaluate(() => document.documentElement.dataset.theme),
    );
    if (width < 640) {
      await page.keyboard.press("Escape");
    }

    if (width < 768) await page.getByRole("button", { name: "Open navigation" }).click();
    await page.getByRole("link", { name: "POS Terminal" }).first().click();
    await page.waitForURL(/\/en\/pos$/, { timeout: 20000 });
    await page.waitForTimeout(800);
    const pos = await page.evaluate(() => ({
      url: location.pathname,
      layout: document.querySelector("[data-pos-layout]")?.getAttribute("data-pos-layout") ?? null,
      dashboardExit: [...document.querySelectorAll("a")].some((a) => a.getAttribute("aria-label") === "Dashboard"),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    }));
    check("pos.staysOpen", pos.url === "/en/pos" && Boolean(pos.layout), pos);
    check("pos.hasExit", pos.dashboardExit, pos);
    check("pos.noOverflow", pos.overflow <= 1, pos);

    await page.goto(`${BASE}/en/orders`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1000);
    const orders = await page.evaluate(() => {
      const tabs = document.querySelector('[role="tablist"]');
      const tabsCard = tabs?.closest(".page-header");
      const rect = (el) => { const r = el?.getBoundingClientRect(); return r ? { x: Math.round(r.x), right: Math.round(r.right), width: Math.round(r.width) } : null; };
      return {
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        tabs: rect(tabs),
        tabsCard: rect(tabsCard),
        viewport: window.innerWidth,
      };
    });
    check("orders.noOverflow", orders.overflow <= 1, orders);
    check("orders.tabsContained", Boolean(orders.tabs) && orders.tabs.right <= orders.viewport + 1, orders);
    check("orders.tabsCardContained", Boolean(orders.tabsCard) && orders.tabsCard.right <= orders.viewport + 1, orders);
  } catch (error) {
    check("harness", false, String(error));
  }

  check("console.noErrors", errors.length === 0, errors.slice(0, 8));
  results.push({ width, name: "summary", ok: results.filter((r) => r.width === width && !r.ok).length === 0, detail: undefined });
  await context.close();
}

await browser.close();
await writeFile(path.join(OUT, "UI_REGRESSIONS.json"), JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`UI regressions: ${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exitCode = 1;
