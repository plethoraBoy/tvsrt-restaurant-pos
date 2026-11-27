import { chromium } from '@playwright/test';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
await page.goto('http://localhost:3000/en/login', { waitUntil: 'domcontentloaded' });
await page.locator('input[type=email]').first().fill('admin@pos.com');
await page.locator('form input').nth(1).fill('password123');
await page.getByRole('button', { name: 'Sign in' }).click();
await page.waitForURL('**/en', { timeout: 20000 });
await page.goto('http://localhost:3000/en/menu', { waitUntil: 'networkidle' }).catch(() => {});
const out = await page.evaluate(() => {
  const inner = [...document.querySelectorAll('span.ui-badge')].find(el => /^(1|2)$/.test((el.textContent || '').trim()) && el.children.length === 0);
  if (!inner) return 'not found';
  const ancestors = [];
  let n = inner;
  while (n && ancestors.length < 5) {
    const s = getComputedStyle(n);
    ancestors.push({ html: n.outerHTML.slice(0, 400), color: s.color, bg: s.backgroundColor, tone: n.getAttribute('data-tone') });
    n = n.parentElement;
  }
  return ancestors;
});
console.log(JSON.stringify(out, null, 2));
await browser.close();
