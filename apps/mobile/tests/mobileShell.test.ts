import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { applyPairingToken, PAIRING_TOKEN_HEADER } from "@/lib/api/pairingHeaders";
import { friendlyApiMessage, toPosApiError } from "@/lib/api/errors";
import { normalizeLanUrl, parsePairingPayload } from "@/lib/api/url";
import { toPinLoginRequest, toPinLoginResult, PIN_RULE } from "@/features/auth/pinRequest";
import { canEnterApp, decideRoute, decisionTarget } from "@/features/auth/guard";
import { backoffDelay, probeConnection } from "@/features/connection/probe";

describe("root provider wiring", () => {
  it("mounts the design-system ToastProvider used by the rebuilt screens", () => {
    const root = fileURLToPath(new URL("../", import.meta.url));
    const providers = fs.readFileSync(path.join(root, "src", "providers", "AppProviders.tsx"), "utf8");
    expect(providers).toContain('from "@/components/design-system"');
    expect(providers).toContain("<ToastProvider>");
  });

  it("provides a session-aware root route instead of an unmatched route", () => {
    const root = fileURLToPath(new URL("../", import.meta.url));
    const index = fs.readFileSync(path.join(root, "src", "app", "index.tsx"), "utf8");
    const bootstrap = fs.readFileSync(
      path.join(root, "src", "features", "auth", "SessionBootstrap.tsx"),
      "utf8",
    );
    expect(index).toContain("<Redirect");
    expect(index).toContain("decisionTarget(decision)");
    expect(bootstrap).not.toContain('if (pathname === "/") return null;');
  });

  it("mounts SafeAreaProvider so screens get correct device insets", () => {
    const root = fileURLToPath(new URL("../", import.meta.url));
    const layout = fs.readFileSync(path.join(root, "src", "app", "_layout.tsx"), "utf8");
    expect(layout).toContain("SafeAreaProvider");
    expect(layout).toContain("<SafeAreaProvider>");
  });

  it("centralizes clamped safe-area handling in the POS shell", () => {
    const root = fileURLToPath(new URL("../", import.meta.url));
    const shell = fs.readFileSync(path.join(root, "src", "app", "(app)", "_layout.tsx"), "utf8");
    expect(shell).toContain("useClampedSafeAreaInsets");
    expect(shell).toContain("<AppHeader");
    expect(shell).toContain("<AppFooterNav");
  });

  it("keeps the header clean and moves sign out to Profile", () => {
    const root = fileURLToPath(new URL("../", import.meta.url));
    const shell = fs.readFileSync(path.join(root, "src", "app", "(app)", "_layout.tsx"), "utf8");
    const profile = fs.readFileSync(path.join(root, "src", "features", "profile", "ProfileScreen.tsx"), "utf8");
    expect(shell).toContain("<StatusBadge");
    expect(shell).not.toContain('label="Sign out"');
    expect(shell).toContain("SECONDARY_TITLE_KEYS[pathname]");
    expect(profile).toContain("<ConfirmationDialog");
    expect(profile).toContain('confirmLabel="Sign out"');
  });
});

describe("mobile POS server URL normalization", () => {
  it("turns a bare LAN address into http://<ip>:3000/api", () => {
    expect(normalizeLanUrl("192.168.1.24")).toBe("http://192.168.1.24:3000/api");
    expect(normalizeLanUrl("http://192.168.1.24")).toBe("http://192.168.1.24:3000/api");
    expect(normalizeLanUrl("  192.168.1.24:3000/api  ")).toBe("http://192.168.1.24:3000/api");
  });

  it("preserves an explicitly entered LAN port", () => {
    expect(normalizeLanUrl("10.0.0.7:4000")).toBe("http://10.0.0.7:4000/api");
  });

  it("keeps HTTPS for real hostnames and rejects bad input", () => {
    expect(normalizeLanUrl("https://pos.example.com")).toBe("https://pos.example.com/api");
    expect(() => normalizeLanUrl("  ")).toThrow();
    expect(() => normalizeLanUrl("999.1.1.1")).toThrow();
  });

  it("parses QR codes in URL, JSON and deep-link forms", () => {
    expect(parsePairingPayload("http://192.168.4.2:3000/api")).toEqual({
      serverUrl: "http://192.168.4.2:3000/api",
      token: null,
    });
    expect(parsePairingPayload('{"url":"192.168.4.2","pairingToken":"secret"}')).toEqual({
      serverUrl: "http://192.168.4.2:3000/api",
      token: "secret",
    });
    expect(parsePairingPayload("skyview-pos://pair?url=192.168.4.2&token=abc123")).toEqual({
      serverUrl: "http://192.168.4.2:3000/api",
      token: "abc123",
    });
  });
});

describe("pairing token header", () => {
  it("adds X-Pairing-Token to a request without dropping other headers", () => {
    const headers = applyPairingToken({ Authorization: "Bearer token", "Content-Type": "application/json" }, " pos-secret ");
    expect(headers.get(PAIRING_TOKEN_HEADER)).toBe("pos-secret");
    expect(headers.get("Authorization")).toBe("Bearer token");
    expect(headers.get("Content-Type")).toBe("application/json");
  });

  it("removes a stale header when no pairing token is configured", () => {
    const headers = applyPairingToken({ [PAIRING_TOKEN_HEADER]: "old" }, "  ");
    expect(headers.has(PAIRING_TOKEN_HEADER)).toBe(false);
  });
});

describe("PIN login request mapping", () => {
  it("sends exactly one identifier and the PIN as a string", () => {
    expect(toPinLoginRequest({ username: " cashier ", pin: "1234" })).toEqual({ username: "cashier", pin: "1234" });
    expect(toPinLoginRequest({ userId: " usr-1 ", pin: "12345678" })).toEqual({ userId: "usr-1", pin: "12345678" });
  });

  it("rejects both identifiers, missing identifiers and invalid PINs", () => {
    expect(() => toPinLoginRequest({ username: "a", userId: "b", pin: "1234" })).toThrow();
    expect(() => toPinLoginRequest({ pin: "1234" })).toThrow();
    expect(() => toPinLoginRequest({ username: "a", pin: "12" })).toThrow(PIN_RULE);
    expect(() => toPinLoginRequest({ username: "a", pin: "12ab" })).toThrow(PIN_RULE);
  });

  it("normalizes the backend auth response into the persisted session shape", () => {
    const result = toPinLoginResult({
      accessToken: "access",
      refreshToken: "refresh",
      expiresAt: "2026-11-26T10:00:00.000Z",
      user: { id: "usr-1", username: "cashier", name: "Casey", role: "CASHIER", permissions: ["pos.sell"] },
    });
    expect(result.user).toMatchObject({ id: "usr-1", username: "cashier", name: "Casey" });
    expect(result.user.permissions).toEqual(["pos.sell"]);
    expect(result.accessToken).toBe("access");
    expect(() => toPinLoginResult({ accessToken: "access" })).toThrow();
  });
});

describe("typed API errors", () => {
  it("maps pairing and credential failures to actionable messages", () => {
    expect(toPosApiError({ status: 401, payload: { code: "pairing.invalid" } }).code).toBe("PAIRING_INVALID");
    expect(friendlyApiMessage({ status: 401, payload: { code: "pairing.invalid" } })).toMatch(/Pairing failed/);
    expect(friendlyApiMessage({ status: 401, payload: { message: "api.errors.invalidCredentials" } })).toMatch(
      /PIN doesn't match/,
    );
    expect(toPosApiError({ status: 429, payload: {} }).retryable).toBe(true);
    expect(toPosApiError({ status: 0, message: "Network request failed" }).code).toBe("NETWORK_ERROR");
  });
});

describe("auth guard decision", () => {
  it("waits for hydration before choosing a route", () => {
    expect(decideRoute({ status: "loading", configured: false, authenticated: false })).toBe("loading");
    expect(canEnterApp({ status: "loading", configured: true, authenticated: true })).toBe(false);
  });

  it("sends unpaired devices to Connect and paired devices to Login", () => {
    expect(decideRoute({ status: "ready", configured: false, authenticated: false })).toBe("connect");
    expect(decideRoute({ status: "ready", configured: true, authenticated: false })).toBe("login");
  });

  it("only allows the app shell with a ready authenticated session", () => {
    const ready = { status: "ready" as const, configured: true, authenticated: true };
    expect(decideRoute(ready)).toBe("app");
    expect(canEnterApp(ready)).toBe(true);
    expect(decisionTarget("app")).toBe("/dashboard");
    expect(decisionTarget("connect")).toBe("/connect");
  });
});

describe("connection retry backoff", () => {
  it("backs off exponentially with a cap", () => {
    expect(backoffDelay(0)).toBe(0);
    expect(backoffDelay(1)).toBe(800);
    expect(backoffDelay(2)).toBe(1600);
    expect(backoffDelay(20)).toBe(5000);
  });

  it("reports a reachable proxy as online after two failures", async () => {
    let probeCalls = 0;
    const fetchImpl = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      expect(url).toBe("http://192.168.1.5:3000/api/auth/me");
      probeCalls += 1;
      if (probeCalls < 3) throw new Error("offline");
      // No bearer token yet: 401 is the expected, healthy response.
      return new Response("{}", { status: 401 });
    }) as unknown as typeof fetch;

    const result = await probeConnection("http://192.168.1.5:3000/api", "secret", {
      fetchImpl,
      sleep: async () => undefined,
    });
    expect(result).toEqual({ status: "online", attempts: 3 });
  });

  it("detects a rejected pairing token separately from an offline server", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ code: "pairing.invalid" }), { status: 401 }),
    ) as unknown as typeof fetch;

    await expect(
      probeConnection("http://192.168.1.5:3000/api", "wrong", { fetchImpl, sleep: async () => undefined }),
    ).resolves.toMatchObject({ status: "pairing-invalid" });
  });
});
