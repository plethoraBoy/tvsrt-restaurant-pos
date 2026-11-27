import { INTEGRATION_LABELS, PROVIDER_LABELS, interpolate } from "./constants";
import type {
  IntegrationConnection,
  IntegrationLog,
  IntegrationProvider,
  IntegrationStatus,
} from "./types";

export function formatTimestamp(value: string | null | undefined, locale: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date);
  } catch {
    return date.toISOString();
  }
}

function matches(term: string, values: Array<string | null | undefined>): boolean {
  if (!term) return true;
  return values.some((value) => String(value ?? "").toLowerCase().includes(term));
}

export function filterConnections(
  connections: readonly IntegrationConnection[],
  search: string,
  status: string,
  providers?: readonly IntegrationProvider[],
): IntegrationConnection[] {
  const term = search.trim().toLowerCase();
  return connections.filter((connection) => {
    if (providers?.length && !providers.includes(connection.provider)) return false;
    if (status === "enabled" && !connection.enabled) return false;
    if (status === "disabled" && connection.enabled) return false;
    if (status !== "all" && status !== "enabled" && status !== "disabled") {
      if (connection.status.toLowerCase() !== status.toLowerCase()) return false;
    }
    return matches(term, [
      connection.displayName,
      connection.provider,
      connection.id,
      connection.status,
      connection.endpoint,
      connection.secretRef,
    ]);
  });
}

export function filterLogs(
  logs: readonly IntegrationLog[],
  search: string,
  provider: string,
  status: string,
): IntegrationLog[] {
  const term = search.trim().toLowerCase();
  return logs.filter((log) => {
    if (provider && provider !== "all" && log.provider.toLowerCase() !== provider.toLowerCase()) {
      return false;
    }
    if (status && status !== "all" && log.status.toLowerCase() !== status.toLowerCase()) {
      return false;
    }
    return matches(term, [log.id, log.provider, log.event, log.message, log.actorId]);
  });
}

export interface StatusRow {
  id: string;
  area: string;
  value: string;
  detail: string;
}

/** Every row is derived from the status response; missing fields stay hidden. */
export function statusRows(status: IntegrationStatus | undefined): StatusRow[] {
  if (!status) return [];
  const rows: StatusRow[] = [
    {
      id: "framework",
      area: INTEGRATION_LABELS.title,
      value: status.enabled ? INTEGRATION_LABELS.enabledState : INTEGRATION_LABELS.disabledState,
      detail: "",
    },
    {
      id: "audit",
      area: INTEGRATION_LABELS.auditEnabled,
      value: status.auditEnabled ? INTEGRATION_LABELS.enabledState : INTEGRATION_LABELS.disabledState,
      detail: "",
    },
    {
      id: "outbox",
      area: INTEGRATION_LABELS.outboxEnabled,
      value: status.outboxEnabled ? INTEGRATION_LABELS.enabledState : INTEGRATION_LABELS.disabledState,
      detail: "",
    },
  ];
  if (status.retry) {
    rows.push({
      id: "retry",
      area: INTEGRATION_LABELS.retryPolicy,
      value: interpolate(INTEGRATION_LABELS.retryValue, {
        attempts: status.retry.maxAttempts,
        base: status.retry.baseMs,
        max: status.retry.maxMs,
      }),
      detail: "",
    });
  }
  if (status.payments) {
    rows.push({
      id: "payments",
      area: PROVIDER_LABELS.PAYMENT_GATEWAY,
      value: status.payments.configured
        ? INTEGRATION_LABELS.configured
        : INTEGRATION_LABELS.notConfiguredShort,
      detail: `${status.payments.provider} · ${status.payments.currency} · ${status.payments.captureMode}`,
    });
  }
  if (status.whatsapp) {
    rows.push({
      id: "whatsapp",
      area: PROVIDER_LABELS.WHATSAPP,
      value: status.whatsapp.configured
        ? INTEGRATION_LABELS.configured
        : INTEGRATION_LABELS.notConfiguredShort,
      detail: `${status.whatsapp.provider} · ${status.whatsapp.apiVersion} · ${status.whatsapp.defaultLocale}`,
    });
  }
  return rows;
}

export interface WebhookRow {
  id: string;
  provider: string;
  endpoint: string;
  secretState: string;
}

/** Endpoint addresses are built only from the public base URL in status. */
export function webhookRows(status: IntegrationStatus | undefined): WebhookRow[] {
  const base = status?.webhookPublicBaseUrl?.replace(/\/+$/, "");
  return [
    {
      id: "whatsapp-webhook",
      provider: PROVIDER_LABELS.WHATSAPP,
      endpoint: base ? `${base}/api/integrations/webhooks/whatsapp` : INTEGRATION_LABELS.notConfigured,
      secretState:
        status?.whatsapp?.hasWebhookSecret
          ? INTEGRATION_LABELS.hasSecret
          : INTEGRATION_LABELS.noSecret,
    },
    {
      id: "payments-webhook",
      provider: PROVIDER_LABELS.PAYMENT_GATEWAY,
      endpoint: base ? `${base}/api/integrations/webhooks/payments` : INTEGRATION_LABELS.notConfigured,
      secretState:
        status?.payments?.hasWebhookSecret
          ? INTEGRATION_LABELS.hasSecret
          : INTEGRATION_LABELS.noSecret,
    },
  ];
}

/** Accepts environment variable names only; never a secret value. */
export function isValidSecretRef(value: string): boolean {
  return /^[A-Z][A-Z0-9_]*$/.test(value.trim());
}

export function isWebhookLog(log: IntegrationLog): boolean {
  const value = `${log.provider} ${log.event} ${log.message}`.toLowerCase();
  return value.includes("webhook") || value.includes("whatsapp") || value.includes("signature");
}
