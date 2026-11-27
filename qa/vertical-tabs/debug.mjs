import { chromium } from "@playwright/test";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 375, height: 844 } });
await page.goto("http://127.0.0.1:3000/en/login", { waitUntil: "domcontentloaded" });
await page.locator('input[type="email"], input[name="identifier"]').first().fill("admin@pos.com");
await page.locator('input[type="password"]').first().fill("password123");
await page.locator('button[type="submit"]').first().click();
await page.waitForFunction(() => !location.pathname.includes("/login"), undefined, { timeout: 30000 });
await page.goto("http://127.0.0.1:3000/en/pos", { waitUntil: "domcontentloaded" });
await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
await page.waitForTimeout(500);
console.log(JSON.stringify(await page.evaluate(() => ({
  path: location.pathname,
  tabs: Array.from(document.querySelectorAll(".tabs")).map((t) => ({
    orientation: t.getAttribute("data-orientation"),
    classes: t.className,
    visible: Boolean(t.getBoundingClientRect().width),
    labels: Array.from(t.querySelectorAll('[role="tab"]')).map((b) => b.textContent?.trim()).slice(0, 8),
  })),
  headings: Array.from(document.querySelectorAll("h1,h2")).map((h) => h.textContent?.trim()).slice(0, 10),
})), null, 2));
await browser.close();
