import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const OUT = "qa/pos-redesign/evidence/cart-visibility";
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const widths = [375, 768, 1024, 1440];
const results = [];

for (const width of widths) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, locale: "en-US" });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto("http://127.0.0.1:3000/en/login", { waitUntil: "domcontentloaded" });
    await page.locator('input[name="identifier"]').fill("admin@pos.com");
    await page.locator('input[name="password"]').fill("password123");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/(en)?\/?$/, { timeout: 30000 });
    await page.goto("http://127.0.0.1:3000/en/pos", { waitUntil: "domcontentloaded" });
    const tile = page.locator('.pos-tile[data-pos-action="quick-add"]:not([disabled])').first();
    await tile.waitFor({ state: "visible", timeout: 20000 });
    await tile.click();
    await page.waitForTimeout(500);
    const measured = await page.evaluate(() => {
      const cart = document.querySelector('aside[aria-label="Current order"]');
      const region = document.querySelector('[role="region"][aria-label="Current order"]');
      const menu = document.querySelector('section[aria-label="Point of Sale"]');
      const rect = (element) => {
        if (!element) return null;
        const box = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return {
          x: Math.round(box.x), y: Math.round(box.y),
          width: Math.round(box.width), height: Math.round(box.height),
          display: style.display, visibility: style.visibility,
        };
      };
      const firstLine = region?.querySelector("article");
      const actions = [...document.querySelectorAll("button")]
        .filter((button) => /place order|save|print|clear cart/i.test(button.textContent ?? ""));
      const visibleActions = actions.filter((button) => {
        const box = button.getBoundingClientRect();
        return box.width > 0 && box.height > 0;
      });
      return {
        innerWidth: window.innerWidth,
        cart: rect(cart),
        region: rect(region),
        firstLine: rect(firstLine),
        menu: rect(menu),
        cartLines: region?.querySelectorAll("article").length ?? 0,
        actionButtons: actions
          .map((button) => (button.textContent ?? "").replace(/\s+/g, " ").trim())
          .slice(0, 12),
        visibleActionCount: visibleActions.length,
        lineFullyInRegion: Boolean(firstLine && region &&
          firstLine.getBoundingClientRect().top >= region.getBoundingClientRect().top - 1 &&
          firstLine.getBoundingClientRect().bottom <= region.getBoundingClientRect().bottom + 1),
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    await page.screenshot({ path: `${OUT}/w${width}.png`, fullPage: false });
    results.push({ width, ...measured, errors });
  } catch (error) {
    results.push({ width, error: String(error), errors });
  }
  await context.close();
}

await browser.close();
console.log(JSON.stringify(results, null, 2));
