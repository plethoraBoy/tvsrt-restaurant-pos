/** Wire shapes for the connection-free integration endpoints. */

export const INTEGRATION_PROVIDERS = [
  "PAYMENT_GATEWAY",
  "WHATSAPP",
  "ONLINE_ORDERING",
  "DELIVERY_PLATFORM",
  "ACCOUNTING",
  "TAX",
  "EMAIL_SMS",
  "WEBHOOK",
] as const;

export type IntegrationProvider = (typeof INTEGRATION_PROVIDERS)[number];

export interface IntegrationConnection {
  id: string;
  provider: IntegrationProvider;
  displayName: string;
  enabled: boolean;
  status: string;
  endpoint?: string | null;
  /** Environment variable name only. Values are never accepted or returned. */
  secretRef?: string | null;
  lastSyncAt?: string | null;
  lastError?: string | null;
  branchId?: string | null;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface IntegrationLog {
  id: string;
  provider: string;
  event: string;
  status: string;
  message: string;
  actorId?: string | null;
  createdAt: string;
}

export interface IntegrationStatus {
  enabled: boolean;
  auditEnabled: boolean;
  outboxEnabled: boolean;
  retry?: { maxAttempts: number; baseMs: number; maxMs: number };
  webhookPublicBaseUrl?: string;
  whatsapp?: {
    enabled: boolean;
    configured: boolean;
    provider: string;
    apiVersion: string;
    defaultLocale: string;
    hasWebhookSecret: boolean;
  };
  payments?: {
    enabled: boolean;
    configured: boolean;
    provider: string;
    currency: string;
    captureMode: string;
    hasWebhookSecret: boolean;
  };
  [key: string]: unknown;
}

export interface ConnectionPayload {
  provider: IntegrationProvider;
  displayName: string;
  enabled: boolean;
  status: string;
  endpoint?: string;
  secretRef?: string;
}
