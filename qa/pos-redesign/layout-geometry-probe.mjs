import { chromium } from "@playwright/test";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const results = [];
for (const width of [320, 375, 768, 1024, 1440]) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:3000/en/login", { waitUntil: "domcontentloaded" });
  await page.locator('input[name="identifier"], input[name="email"], input[type="email"]').first().fill("admin@pos.com");
  await page.locator('input[type="password"]').first().fill("password123");
  await page.locator('button[type="submit"]').first().click();
  await page.waitForFunction(() => !location.pathname.includes("/login"), undefined, { timeout: 30000 });
  await page.goto("http://127.0.0.1:3000/en/pos", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".pos-tile", { timeout: 20000 });
  const heldTrigger = page.locator('button[data-pos-held-orders]').first();
  if (await heldTrigger.count()) {
    await heldTrigger.click().catch(() => undefined);
    await page.locator('section[aria-label="Held orders"]').waitFor({ state: "visible", timeout: 5000 }).catch(() => undefined);
  }
  const data = await page.evaluate(() => {
    const rect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    };
    const mainGrid = document.querySelector('section[aria-label="Point of Sale"] > div.grid');
    const menu = document.querySelector('section[aria-label="Point of Sale"]');
    const tile = document.querySelector('.pos-tile[data-pos-action="quick-add"]:not([disabled])');
    const held = document.querySelector('section[aria-label="Held orders"]');
    const setup = document.querySelector('section[aria-label="Order setup"]');
    const cart = document.querySelector('aside[aria-label="Current order"]');
    return {
      viewport: { w: window.innerWidth, h: window.innerHeight, scrollH: document.documentElement.scrollHeight },
      mainGrid: rect(mainGrid),
      mainGridClass: mainGrid?.className,
      menu: rect(menu),
      tile: rect(tile),
      tileInView: Boolean(tile && (() => { const r = tile.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; })()),
      held: rect(held),
      setup: rect(setup),
      cart: rect(cart),
      mobileView: [...document.querySelectorAll("button")].find((b) => /All items|Current order/i.test(b.textContent ?? ""))?.textContent?.trim(),
    };
  });
  results.push({ width, ...data });
  await context.close();
}
await browser.close();
console.log(JSON.stringify(results, null, 2));
