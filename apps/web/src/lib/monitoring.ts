/**
 * Optional, dependency-free Sentry reporter for the browser.
 * A Sentry DSN is public by design; no secrets or personal data are sent.
 * Absent DSN = no-op, so the POS works normally without monitoring.
 */

let cached: { endpoint: string; publicKey: string; projectId: string } | null | undefined;

function target() {
  if (cached !== undefined) return cached;
  const raw = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!raw) {
    cached = null;
    return null;
  }
  try {
    const url = new URL(raw);
    const publicKey = url.username;
    const projectId = url.pathname.replace(/^\//, "").replace(/\/$/, "");
    if (!publicKey || !projectId || !url.hostname) throw new Error("invalid DSN");
    cached = { publicKey, projectId, endpoint: `${url.protocol}//${url.host}/api/${projectId}/envelope/` };
  } catch {
    cached = null;
  }
  return cached;
}

function redact(value: string): string {
  return value
    .replace(/(?:postgres(?:ql)?|redis):\/\/[^\s'"<>]+/gi, "[URL_REDACTED]")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[JWT_REDACTED]")
    .replace(/(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, "[AUTH_REDACTED]")
    .replace(/(password|secret|token)\s*[:=]\s*\S+/gi, "$1=[REDACTED]")
    .slice(0, 1000);
}

export function captureWebException(error: unknown, context: { route?: string; operation?: string } = {}): void {
  const t = target();
  if (!t) return;
  const err = error instanceof Error ? error : new Error(String(error));
  const eventId = Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  const event = {
    event_id: eventId,
    timestamp: new Date().toISOString(),
    level: "error",
    platform: "javascript",
    environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || "production",
    release: process.env.NEXT_PUBLIC_SENTRY_RELEASE,
    exception: { values: [{ type: err.name, value: redact(err.message), stacktrace: { frames: [] } }] },
    tags: { service: "web", operation: context.operation },
    request: context.route ? { url: redact(context.route) } : undefined,
  };
  const envelope = [
    JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString() }),
    JSON.stringify({ type: "event", content_type: "application/json" }),
    JSON.stringify(event),
  ].join("\n");
  void fetch(t.endpoint, {
    method: "POST",
    headers: { "content-type": "application/x-sentry-envelope", "x-sentry-auth": `Sentry sentry_key=${t.publicKey}, sentry_version=7` },
    body: envelope,
  }).catch(() => {});
}
