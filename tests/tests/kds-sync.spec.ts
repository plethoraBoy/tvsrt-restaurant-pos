import { ApiClient, MemoryTokenStorage } from "@restaurant-pos/api-client";
import { createUuid } from "@restaurant-pos/business-logic";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

const apiBaseUrl = process.env.POS_E2E_BASE_URL;
const webBaseUrl = process.env.POS_WEB_BASE_URL;
const locale = process.env.POS_E2E_LOCALE ?? "en";
const email = process.env.POS_E2E_EMAIL ?? "admin@pos.com";
const password = process.env.POS_E2E_PASSWORD ?? "password123";

const describeKds = apiBaseUrl && webBaseUrl ? test.describe : test.describe.skip;

interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    branchId?: string | null;
    branchName?: string | null;
  };
}

interface Branch {
  id: string;
}

interface MenuItem {
  id: string;
  price: number;
  taxRate?: number;
}

interface OrderResponse {
  id: string;
  orderNumber?: string | null;
  total: number;
}

interface KitchenTicket {
  id: string;
  orderId: string;
  status: string;
}

interface AuthSeed {
  accessToken: string;
  refreshToken: string;
  user: LoginResponse["user"];
}

function trimTrailingSlash(value: string): string {
  return value.replace(/\/$/, "");
}

async function openKitchen(
  context: BrowserContext,
  baseUrl: string,
  activeLocale: string,
  auth: AuthSeed,
): Promise<Page> {
  await context.addInitScript((seed: AuthSeed) => {
    window.localStorage.setItem("accessToken", seed.accessToken);
    window.localStorage.setItem("refreshToken", seed.refreshToken);
    window.localStorage.setItem("user", JSON.stringify(seed.user));
  }, auth);

  const page = await context.newPage();
  await page.goto(`${trimTrailingSlash(baseUrl)}/${activeLocale}/kitchen`);
  await expect(page.getByTestId("kitchen-board")).toBeVisible();
  await expect(
    page.locator('[data-testid="kitchen-board"][data-connected="true"]'),
  ).toBeVisible();
  return page;
}

async function expectStatusOnBoth(
  pages: readonly Page[],
  orderIdentifier: string,
  status: string,
): Promise<void> {
  for (const page of pages) {
    const card = page
      .getByTestId("kitchen-ticket")
      .filter({ hasText: orderIdentifier });
    await expect(card).toBeVisible();
    await expect(card).toHaveAttribute("data-status", status);
  }
}

describeKds("multi-client kitchen display synchronization", () => {
  test("broadcasts new tickets and status changes to two kitchen clients", async ({
    browser,
  }) => {
    if (!apiBaseUrl || !webBaseUrl) return;

    const storage = new MemoryTokenStorage();
    const client = new ApiClient({
      baseUrl: `${trimTrailingSlash(apiBaseUrl)}/api`,
      storage,
    });

    const login = await client.post<LoginResponse>("/auth/login", {
      email,
      password,
    });
    storage.setTokens({
      accessToken: login.accessToken,
      refreshToken: login.refreshToken,
    });
    expect(login.user.id).toBeTruthy();

    const branches = await client.get<Branch[]>("/branches");
    const branchId = login.user.branchId ?? branches[0]?.id;
    expect(branchId).toBeTruthy();
    if (!branchId) throw new Error("No branch available for the KDS sync test");

    const items = await client.get<MenuItem[]>("/menu-items");
    expect(items.length).toBeGreaterThan(0);
    const menuItem = items[0];
    if (!menuItem) throw new Error("No menu item available for the KDS sync test");

    const auth: AuthSeed = {
      accessToken: login.accessToken,
      refreshToken: login.refreshToken,
      user: login.user,
    };

    const kitchenContextA = await browser.newContext();
    const kitchenContextB = await browser.newContext();
    try {
      const pages = await Promise.all([
        openKitchen(kitchenContextA, webBaseUrl, locale, auth),
        openKitchen(kitchenContextB, webBaseUrl, locale, auth),
      ]);

      const order = await client.post<OrderResponse>(
        "/orders",
        {
          branchId,
          type: "DINE_IN",
          items: [
            {
              menuItemId: menuItem.id,
              addonIds: [],
              quantity: 1,
              unitPriceMinor: Math.round(menuItem.price * 100),
              addonTotalMinor: 0,
              taxRule: {
                cgstRate: (menuItem.taxRate ?? 0) / 2,
                sgstRate: (menuItem.taxRate ?? 0) / 2,
                igstRate: 0,
                mode: "EXCLUSIVE",
                interState: false,
              },
            },
          ],
          idempotencyKey: createUuid(),
        },
        { headers: { "Idempotency-Key": createUuid() } },
      );
      expect(order.id).toBeTruthy();

      const orderIdentifier = order.orderNumber ?? order.id;
      await expectStatusOnBoth(pages, orderIdentifier, "NEW");

      const tickets = await client.get<KitchenTicket[]>(
        `/kitchen/tickets?branchId=${encodeURIComponent(branchId)}`,
      );
      const ticket = tickets.find((candidate) => candidate.orderId === order.id);
      expect(ticket).toBeTruthy();
      if (!ticket) throw new Error("No kitchen ticket was created for the order");

      const statuses = ["ACCEPTED", "PREPARING", "READY"] as const;
      for (const status of statuses) {
        await client.patch(`/kitchen/tickets/${ticket.id}`, { status });
        await expectStatusOnBoth(pages, orderIdentifier, status);
      }
    } finally {
      await kitchenContextA.close();
      await kitchenContextB.close();
    }
  });
});
