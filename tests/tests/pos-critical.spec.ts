import { expect, test, type ConsoleMessage } from "@playwright/test";

const apiBaseUrl = process.env.POS_E2E_BASE_URL;
const webBaseUrl = process.env.POS_WEB_BASE_URL;
const locale = process.env.POS_E2E_LOCALE ?? "en";
const email = process.env.POS_E2E_EMAIL ?? "admin@pos.com";
const password = process.env.POS_E2E_PASSWORD ?? "password123";

const describePos = apiBaseUrl && webBaseUrl ? test.describe : test.describe.skip;

interface OrderResponse {
  id: string;
  orderNumber?: string | null;
}

function trimTrailingSlash(value: string): string {
  return value.replace(/\/$/, "");
}

describePos("critical POS workflow", () => {
  test("places a real order from menu selection to persistence", async ({ page }) => {
    if (!apiBaseUrl || !webBaseUrl) return;

    const consoleErrors: string[] = [];
    const recordConsole = (message: ConsoleMessage) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    };
    page.on("console", recordConsole);
    page.on("pageerror", (error) => consoleErrors.push(error.message));

    await page.goto(`${trimTrailingSlash(webBaseUrl)}/${locale}/login`, {
      waitUntil: "networkidle",
    });
    await page.locator('input[name="identifier"]').first().fill(email);
    await page.locator('input[name="password"]').fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(`**/${locale}`, { timeout: 20_000 });

    // Tokens are memory-only, so navigate inside the SPA rather than reloading.
    await page.getByRole("link", { name: /POS Terminal/ }).first().click();
    await page.waitForURL(`**/${locale}/pos`, { timeout: 20_000 });
    const cartRegion = page.getByRole("region", { name: "Current order" });
    const quickTile = page.locator('.pos-tile[data-pos-action="quick-add"]:not([disabled])').first();
    await expect(quickTile).toBeVisible({ timeout: 20_000 });
    const itemName = (await quickTile.locator("h3").innerText()).trim();
    await quickTile.click();

    // Simple items are added immediately; only choices-bearing items open the
    // customization dialog. Either path must land one line in the current order.
    const dialog = page.getByRole("dialog");
    const hasDialog = await dialog
      .waitFor({ state: "visible", timeout: 1_500 })
      .then(() => true, () => false);
    if (hasDialog) {
      const requiredGroups = dialog.locator("fieldset").filter({
        has: dialog.getByText("Required", { exact: true }),
      });
      for (const group of await requiredGroups.all()) {
        const checkbox = group.locator('input[type="checkbox"]:not([disabled])').first();
        if (await checkbox.count()) await checkbox.check({ force: true });
      }
      await dialog.getByRole("button", { name: /Add item/ }).click();
      await expect(dialog).toBeHidden({ timeout: 10_000 });
    }

    await expect(page.getByRole("complementary", { name: "Current order" })).toBeVisible();
    await expect(cartRegion.locator("article").filter({ hasText: itemName })).toBeVisible();

    const orderResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/orders") &&
        response.request().method() === "POST",
      { timeout: 20_000 },
    );
    await page.getByRole("button", { name: /Place order/ }).click();
    const response = await orderResponse;
    const responseBody = await response.text();
    expect(response.status(), responseBody).toBe(201);
    const order = JSON.parse(responseBody) as OrderResponse;
    expect(order.id).toBeTruthy();

    const orderNumber = order.orderNumber ?? order.id;
    await expect(page.getByText(orderNumber, { exact: false }).first()).toBeVisible({
      timeout: 15_000,
    });

    // Tokens are memory-only in the app; obtain a test token from the API.
    const authResponse = await page.request.post(`${trimTrailingSlash(webBaseUrl)}/api/auth/login`, {
      data: { identifier: email, password },
    });
    expect(authResponse.ok()).toBeTruthy();
    const token = ((await authResponse.json()) as { accessToken?: string }).accessToken;
    expect(token).toBeTruthy();
    const verified = await page.request.get(`${trimTrailingSlash(apiBaseUrl)}/api/orders`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(verified.ok()).toBeTruthy();
    const orders = (await verified.json()) as unknown;
    expect(JSON.stringify(orders)).toContain(order.id);

    expect(consoleErrors).toEqual([]);
  });
});
