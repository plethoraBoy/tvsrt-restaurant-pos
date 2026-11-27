import { chromium } from "@playwright/test";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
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
const result = await page.evaluate(() => {
  const cart = document.querySelector('aside[aria-label="Current order"]');
  const walk = (element, depth = 0) => {
    if (!element || depth > 4) return [];
    const box = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const row = {
      depth,
      tag: element.tagName.toLowerCase(),
      cls: (element.className || "").toString().slice(0, 120),
      role: element.getAttribute("role"),
      label: element.getAttribute("aria-label"),
      h: Math.round(box.height),
      scrollH: element.scrollHeight,
      clientH: element.clientHeight,
      display: style.display,
      flex: style.flex,
      minH: style.minHeight,
      maxH: style.maxHeight,
      overflowY: style.overflowY,
    };
    return [row, ...[...element.children].flatMap((child) => walk(child, depth + 1))];
  };
  return walk(cart);
});
console.log(JSON.stringify(result, null, 2));
await browser.close();
