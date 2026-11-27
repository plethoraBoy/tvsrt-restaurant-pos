/** The shared-secret header enforced by the backend when POS_PAIRING_TOKEN is set. */
export const PAIRING_TOKEN_HEADER = "X-Pairing-Token";

/**
 * Return a copy of `headers` with the current pairing token applied.
 * An empty token removes the header so an unpaired install never sends a
 * blank secret to a server that requires one.
 */
export function applyPairingToken(headers?: HeadersInit | null, token?: string | null): Headers {
  const next = new Headers(headers ?? undefined);
  const value = token?.trim();
  if (value) next.set(PAIRING_TOKEN_HEADER, value);
  else next.delete(PAIRING_TOKEN_HEADER);
  return next;
}
