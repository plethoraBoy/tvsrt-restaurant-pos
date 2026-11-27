import { connectSocket, socket } from "@/lib/socket";

/**
 * One ref-counted subscription manager for all realtime topics. Individual
 * hooks subscribe/unsubscribe; the underlying socket listeners are attached
 * once per app instance and removed on logout by `performLogout()`.
 */
export const REALTIME_EVENTS = [
  "order:new",
  "order:updated",
  "ticket:updated",
  "item:updated",
] as const;

export type RealtimeEvent = (typeof REALTIME_EVENTS)[number];
type Handler = (payload: unknown) => void;

const listeners = new Map<RealtimeEvent, Set<Handler>>();
/** Socket callbacks we installed, kept so logout can detach them completely. */
const socketHandlers = new Map<RealtimeEvent, (payload: unknown) => void>();
let attached = false;

const clientId =
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `web-${Date.now()}`;

function isOwnEcho(payload: unknown): boolean {
  if (!payload || typeof payload !== "object") return false;
  const candidate = payload as { clientId?: unknown; terminalId?: unknown };
  return candidate.clientId === clientId || candidate.terminalId === clientId;
}

function attachOnce(): void {
  if (attached) return;
  attached = true;
  for (const event of REALTIME_EVENTS) {
    const handler = (payload: unknown) => {
      if (isOwnEcho(payload)) return;
      const queue = listeners.get(event);
      if (!queue) return;
      // Batch a burst of events into one callback per animation frame tick.
      const pending = Array.from(queue);
      if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => pending.forEach((listener) => listener(payload)));
      } else {
        pending.forEach((listener) => listener(payload));
      }
    };
    socket.on(event, handler);
    socketHandlers.set(event, handler);
  }
}

/** Subscribe to one or more topics; returns an idempotent unsubscribe. */
export function subscribeRealtime(events: readonly RealtimeEvent[], handler: Handler): () => void {
  attachOnce();
  for (const event of events) {
    const set = listeners.get(event) ?? new Set<Handler>();
    set.add(handler);
    listeners.set(event, set);
  }
  return () => {
    for (const event of events) {
      const set = listeners.get(event);
      set?.delete(handler);
      if (set?.size === 0) listeners.delete(event);
    }
  };
}

/** Connect the shared socket for a branch (called once per terminal scope). */
export function connectRealtime(branchId?: string): void {
  attachOnce();
  connectSocket(branchId);
}

/**
 * Drop all listeners and detach the socket callbacks we installed. Resetting
 * `attached` is essential: without it, a new login would subscribe handlers to
 * a socket with no listeners and would only work after a full reload.
 */
export function clearRealtimeSubscriptions(): void {
  listeners.clear();
  for (const [event, handler] of socketHandlers) {
    socket.off(event, handler);
  }
  socketHandlers.clear();
  attached = false;
}
