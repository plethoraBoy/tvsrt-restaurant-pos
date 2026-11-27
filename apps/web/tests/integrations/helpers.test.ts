import { describe, expect, it } from "vitest";
import {
  filterConnections,
  filterLogs,
  isWebhookLog,
  isValidSecretRef,
  statusRows,
  webhookRows,
} from "@/components/integrations/helpers";
import type {
  IntegrationConnection,
  IntegrationLog,
  IntegrationStatus,
} from "@/components/integrations/types";

const connection = (overrides: Partial<IntegrationConnection> = {}): IntegrationConnection => ({
  id: "conn-1",
  provider: "PAYMENT_GATEWAY",
  displayName: "Razorpay primary",
  enabled: true,
  status: "CONNECTED",
  endpoint: "https://pay.example.test",
  secretRef: "PAYMENT_API_KEY",
  lastSyncAt: "2026-01-02T00:00:00.000Z",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
  ...overrides,
});

const status: IntegrationStatus = {
  enabled: true,
  auditEnabled: true,
  outboxEnabled: false,
  retry: { maxAttempts: 3, baseMs: 100, maxMs: 1000 },
  webhookPublicBaseUrl: "https://pos.example.test/",
  whatsapp: {
    enabled: true,
    configured: true,
    provider: "META",
    apiVersion: "v21",
    defaultLocale: "en",
    hasWebhookSecret: true,
  },
  payments: {
    enabled: true,
    configured: false,
    provider: "RAZORPAY",
    currency: "INR",
    captureMode: "automatic",
    hasWebhookSecret: false,
  },
};

describe("integration helpers", () => {
  it("filters connections by provider, state and secret-free search fields", () => {
    const connections = [
      connection(),
      connection({
        id: "conn-2",
        provider: "WHATSAPP",
        displayName: "WhatsApp support",
        enabled: false,
        status: "DISCONNECTED",
        secretRef: "WHATSAPP_TOKEN_REF",
      }),
    ];

    expect(
      filterConnections(connections, "", "all", ["PAYMENT_GATEWAY"]).map((entry) => entry.id),
    ).toEqual(["conn-1"]);
    expect(filterConnections(connections, "", "disabled").map((entry) => entry.id)).toEqual([
      "conn-2",
    ]);
    expect(filterConnections(connections, "DISCONNECTED", "all").map((entry) => entry.id)).toEqual([
      "conn-2",
    ]);
    expect(filterConnections(connections, "PAYMENT_API_KEY", "all").map((entry) => entry.id)).toEqual([
      "conn-1",
    ]);
    expect(filterConnections(connections, "missing", "all")).toEqual([]);
  });

  it("filters logs by provider, status and search", () => {
    const logs: IntegrationLog[] = [
      {
        id: "log-1",
        provider: "PAYMENT_GATEWAY",
        event: "sync.completed",
        status: "SUCCESS",
        message: "Razorpay synced",
        createdAt: "2026-01-02T00:00:00.000Z",
      },
      {
        id: "log-2",
        provider: "WEBHOOK",
        event: "signature.failed",
        status: "FAILED",
        message: "invalid signature",
        createdAt: "2026-01-03T00:00:00.000Z",
      },
    ];

    expect(filterLogs(logs, "", "all", "FAILED").map((entry) => entry.id)).toEqual(["log-2"]);
    expect(filterLogs(logs, "", "webhook", "all").map((entry) => entry.id)).toEqual(["log-2"]);
    expect(filterLogs(logs, "signature", "all", "all").map((entry) => entry.id)).toEqual(["log-2"]);
    expect(isWebhookLog(logs[1])).toBe(true);
    expect(isWebhookLog(logs[0])).toBe(false);
  });

  it("derives status rows only from the status response", () => {
    const rows = statusRows(status);
    expect(rows.map((row) => row.id)).toEqual(["framework", "audit", "outbox", "retry", "payments", "whatsapp"]);
    expect(rows.find((row) => row.id === "outbox")?.value).toBe("Disabled");
    expect(rows.find((row) => row.id === "retry")?.value).toBe("Max 3 attempts · 100–1000 ms");
    expect(rows.find((row) => row.id === "payments")?.value).toBe("Not configured");
    expect(rows.find((row) => row.id === "whatsapp")?.value).toBe("Configured");
    expect(statusRows(undefined)).toEqual([]);
  });

  it("builds webhook endpoints from the public base URL without displaying secrets", () => {
    const rows = webhookRows(status);
    expect(rows).toEqual([
      {
        id: "whatsapp-webhook",
        provider: "WhatsApp",
        endpoint: "https://pos.example.test/api/integrations/webhooks/whatsapp",
        secretState: "Webhook secret configured",
      },
      {
        id: "payments-webhook",
        provider: "Payment gateway",
        endpoint: "https://pos.example.test/api/integrations/webhooks/payments",
        secretState: "No webhook secret",
      },
    ]);
    expect(webhookRows(undefined)[0].endpoint).toBe("Not configured");
  });

  it("accepts only environment variable names as secret references", () => {
    expect(isValidSecretRef("PAYMENT_API_KEY")).toBe(true);
    expect(isValidSecretRef(" WHATSAPP_TOKEN_REF ")).toBe(true);
    expect(isValidSecretRef("supersecret-value")).toBe(false);
    expect(isValidSecretRef("payment api key")).toBe(false);
    expect(isValidSecretRef("")).toBe(false);
  });
});
