import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Handler = (payload: unknown) => void;

const socketMock = vi.hoisted(() => {
  const listeners = new Map<string, Set<Handler>>();
  return {
    listeners,
    on: vi.fn((event: string, handler: Handler) => {
      const set = listeners.get(event) ?? new Set<Handler>();
      set.add(handler);
      listeners.set(event, set);
    }),
    off: vi.fn((event: string, handler: Handler) => {
      const set = listeners.get(event);
      set?.delete(handler);
      if (set?.size === 0) listeners.delete(event);
    }),
    emit: vi.fn(),
  };
});

vi.mock("@/lib/socket", () => ({
  socket: socketMock,
  connectSocket: vi.fn(),
}));

import {
  clearRealtimeSubscriptions,
  subscribeRealtime,
} from "../../src/lib/realtime/subscriptions";

function emit(event: string, payload: unknown): void {
  for (const handler of socketMock.listeners.get(event) ?? []) handler(payload);
}

describe("realtime re-attach", () => {
  beforeEach(() => {
    vi.stubGlobal("requestAnimationFrame", undefined);
    socketMock.on.mockClear();
    socketMock.off.mockClear();
    socketMock.listeners.clear();
    clearRealtimeSubscriptions();
    socketMock.on.mockClear();
    socketMock.off.mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("detaches socket handlers and reattaches on the next login", () => {
    const first = vi.fn();
    const unsubscribe = subscribeRealtime(["order:new"], first);
    expect(socketMock.on).toHaveBeenCalledTimes(4);
    emit("order:new", { orderNumber: "A" });
    expect(first).toHaveBeenCalledTimes(1);

    clearRealtimeSubscriptions();
    expect(socketMock.off).toHaveBeenCalledTimes(4);
    expect(socketMock.listeners.size).toBe(0);
    unsubscribe();

    // An event on the detached socket must not reach the old handler.
    emit("order:new", { orderNumber: "B" });
    expect(first).toHaveBeenCalledTimes(1);

    const second = vi.fn();
    subscribeRealtime(["order:new"], second);
    expect(socketMock.on).toHaveBeenCalledTimes(8);
    emit("order:new", { orderNumber: "C" });
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).toHaveBeenCalledTimes(1);
  });
});
