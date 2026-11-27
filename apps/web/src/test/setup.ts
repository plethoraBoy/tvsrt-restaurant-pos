import "@testing-library/jest-dom/vitest";

// jsdom does not implement ResizeObserver, which the shared Tabs primitive uses
// to detect tab-list overflow. A minimal stub keeps component tests working.
if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}
