import { describe, expect, it } from "vitest";
import { ApiClient, MemoryTokenStorage } from "@restaurant-pos/api-client";
import { createUuid } from "@restaurant-pos/business-logic";

const baseUrl = process.env.POS_E2E_BASE_URL;
const email = process.env.POS_E2E_EMAIL ?? "admin@pos.com";
const password = process.env.POS_E2E_PASSWORD ?? "password123";

interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: { id: string; role?: { name?: string }; permissions?: string[] };
}

interface Branch {
  id: string;
}

interface MenuItem {
  id: string;
  price: number;
  taxRate?: number;
}

interface KitchenTicket {
  id: string;
  status: string;
}

interface OrderResponse {
  id: string;
  total: number;
  status: string;
}

const describeE2E = baseUrl ? describe : describe.skip;

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

describeE2E("complete restaurant workflow", () => {
  it("logs in, creates an order, updates kitchen, records payment, and reads reports", async () => {
    if (!baseUrl) return;
    const storage = new MemoryTokenStorage();
    const client = new ApiClient({ baseUrl: `${baseUrl.replace(/\/$/, "")}/api`, storage });

    const login = await client.post<LoginResponse>("/auth/login", { email, password });
    storage.setTokens({ accessToken: login.accessToken, refreshToken: login.refreshToken });
    expect(login.user.id).toBeTruthy();

    const branches = await client.get<Branch[]>("/branches");
    expect(branches.length).toBeGreaterThan(0);

    const items = await client.get<MenuItem[]>("/menu-items");
    expect(items.length).toBeGreaterThan(0);

    const order = await client.post<OrderResponse>(
      "/orders",
      {
        branchId: branches[0]!.id,
        type: "DINE_IN",
        items: [
          {
            menuItemId: items[0]!.id,
            addonIds: [],
            quantity: 1,
            unitPriceMinor: Math.round(items[0]!.price * 100),
            addonTotalMinor: 0,
            taxRule: {
              cgstRate: (items[0]!.taxRate ?? 0) / 2,
              sgstRate: (items[0]!.taxRate ?? 0) / 2,
              igstRate: 0,
              mode: "EXCLUSIVE",
              interState: false
            }
          }
        ],
        idempotencyKey: createUuid()
      },
      { headers: { "Idempotency-Key": createUuid() } }
    );
    expect(order.id).toBeTruthy();
    expect(toNumber(order.total)).toBeGreaterThan(0);

    const tickets = await client.get<KitchenTicket[]>("/kitchen/tickets");
    const ticket = tickets.find((candidate) => candidate.status === "NEW") ?? tickets[0];
    if (ticket) {
      await client.patch(`/kitchen/tickets/${ticket.id}`, { status: "ACCEPTED" });
      await client.patch(`/kitchen/tickets/${ticket.id}`, { status: "PREPARING" });
      await client.patch(`/kitchen/tickets/${ticket.id}`, { status: "READY" });
    }

    await client.post(
      "/payments",
      { orderId: order.id, method: "CASH", amountMinor: toNumber(order.total), idempotencyKey: createUuid() },
      { headers: { "Idempotency-Key": createUuid() } }
    );

    const dashboard = await client.get<{ revenue?: number; totalOrders?: number }>("/reports/dashboard");
    expect(dashboard).toBeTruthy();

    const repeated = await client.post<OrderResponse>(
      "/orders",
      {
        branchId: branches[0]!.id,
        type: "DINE_IN",
        items: [
          {
            menuItemId: items[0]!.id,
            addonIds: [],
            quantity: 1,
            unitPriceMinor: Math.round(items[0]!.price * 100),
            addonTotalMinor: 0,
            taxRule: { cgstRate: 0, sgstRate: 0, igstRate: 0, mode: "EXCLUSIVE", interState: false }
          }
        ],
        idempotencyKey: "repeat-key"
      },
      { headers: { "Idempotency-Key": "repeat-key" } }
    );
    expect(repeated.id).toBeTruthy();
  });
});
