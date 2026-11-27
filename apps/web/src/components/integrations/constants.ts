import type { IntegrationProvider } from "./types";

export const INTEGRATION_TABS = [
  "dashboard",
  "payment-gateways",
  "online-ordering",
  "delivery-platforms",
  "accounting",
  "tax",
  "messaging",
  "api-management",
  "webhooks",
  "external-sync",
  "logs",
] as const;

export type IntegrationTab = (typeof INTEGRATION_TABS)[number];

export const INTEGRATION_TAB_LABELS: Record<IntegrationTab, string> = {
  dashboard: "Dashboard",
  "payment-gateways": "Payment gateways",
  "online-ordering": "Online ordering",
  "delivery-platforms": "Delivery platforms",
  accounting: "Accounting",
  tax: "Tax",
  messaging: "Messaging & WhatsApp",
  "api-management": "API management",
  webhooks: "Webhooks",
  "external-sync": "External sync",
  logs: "Logs",
};

export const PROVIDER_LABELS: Record<IntegrationProvider, string> = {
  PAYMENT_GATEWAY: "Payment gateway",
  WHATSAPP: "WhatsApp",
  ONLINE_ORDERING: "Online ordering",
  DELIVERY_PLATFORM: "Delivery platform",
  ACCOUNTING: "Accounting",
  TAX: "Tax",
  EMAIL_SMS: "Email / SMS",
  WEBHOOK: "Webhook",
};

export const TAB_PROVIDERS: Partial<Record<IntegrationTab, readonly IntegrationProvider[]>> = {
  "payment-gateways": ["PAYMENT_GATEWAY"],
  "online-ordering": ["ONLINE_ORDERING"],
  "delivery-platforms": ["DELIVERY_PLATFORM"],
  accounting: ["ACCOUNTING"],
  tax: ["TAX"],
  messaging: ["WHATSAPP", "EMAIL_SMS"],
  webhooks: ["WEBHOOK"],
};

/**
 * New English copy lives here until the lead adds locale keys. No fake
 * connection or status records are supplied anywhere in this module.
 */
export const INTEGRATION_LABELS = {
  title: "Integrations & connectivity",
  subtitle: "Manage secret-free connection metadata, sync attempts and integration activity.",
  connections: "Connections",
  frameworkStatus: "Framework status",
  recentActivity: "Recent integration activity",
  configuredConnections: "Configured connections",
  configuredPayments: "Payment provider configured",
  configuredWhatsapp: "WhatsApp configured",
  syncFailures: "Sync failures",
  open: "Open",
  live: "Live",
  displayName: "Display name",
  provider: "Provider",
  status: "Status",
  endpoint: "Endpoint",
  secretRef: "Secret reference",
  secretRefHelp: "Environment variable name only. Never paste a secret value or private key.",
  lastSync: "Last sync",
  lastError: "Last error",
  enabled: "Enabled",
  actionsColumn: "Actions",
  newConnection: "New connection",
  editConnection: "Edit connection",
  syncNow: "Sync now",
  synced: "Sync attempt recorded",
  connectionSaved: "Connection saved",
  connectionDeleted: "Connection deleted",
  deleteConnection: "Delete connection",
  confirmConnectionDelete: "Delete integration connection?",
  allProviders: "All providers",
  allStatuses: "All statuses",
  syncState: "Sync state",
  enabledState: "Enabled",
  disabledState: "Disabled",
  integrationLogs: "Integration logs",
  event: "Event",
  message: "Message",
  details: "Details",
  actor: "Actor",
  providerStatus: "Provider status",
  webhookEndpoints: "Webhook endpoints",
  webhookBaseUrl: "Public base URL",
  webhookSignatureNote:
    "Webhook events are HMAC-verified and deduplicated before acknowledgement.",
  notConfigured: "Not configured",
  apiManagement: "API management",
  apiCatalog: "Open API catalog",
  apiCatalogHelp: "The live endpoint catalog is maintained by the backend admin workspace.",
  auditEnabled: "Audit logging",
  outboxEnabled: "Outbox",
  retryPolicy: "Retry policy",
  retryValue: "Max {attempts} attempts · {base}–{max} ms",
  configured: "Configured",
  notConfiguredShort: "Not configured",
  hasSecret: "Webhook secret configured",
  noSecret: "No webhook secret",
  externalSync: "External sync",
} as const;

export function interpolate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}
