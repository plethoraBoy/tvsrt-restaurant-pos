/**
 * QR payload for pairing a phone/tablet with the desktop-hosted POS API.
 *
 * The Expo scanner accepts JSON with `serverUrl` and optional `pairingToken`
 * (see apps/mobile/src/lib/api/url.ts). Keeping the payload builder pure makes
 * it easy to verify that a generated code cannot point at the wrong origin.
 */
export interface PairingQrInput {
  serverUrl: string;
  pairingToken?: string | null;
}

export function buildPairingQrPayload(input: PairingQrInput): string {
  const origin = input.serverUrl.trim().replace(/\/+$/, "");
  if (!origin) throw new Error("A LAN server URL is required to generate a pairing code.");
  if (!/^https?:\/\//i.test(origin)) {
    throw new Error("The pairing URL must start with http:// or https://.");
  }
  const serverUrl = origin.toLowerCase().endsWith("/api") ? origin : `${origin}/api`;
  const pairingToken = input.pairingToken?.trim();
  return JSON.stringify({
    serverUrl,
    ...(pairingToken ? { pairingToken } : {}),
  });
}
