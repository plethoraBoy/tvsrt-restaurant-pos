import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  attachWindowStatePersistence,
  readWindowState,
  writeWindowState
} from "../src/main/window-bounds";
import type { BrowserWindowLike } from "../src/types/electron";

function tempFile(): string {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), "pos-bounds-test-")), "window-state.json");
}

function fakeWindow(bounds: { x: number; y: number; width: number; height: number }, maximized = false) {
  const listeners = new Map<string, () => void>();
  const window = {
    listeners,
    isDestroyed: () => false,
    getBounds: () => bounds,
    isMaximized: () => maximized,
    on: (event: string, listener: () => void) => {
      listeners.set(event, listener);
    },
    once: () => undefined,
    removeListener: () => undefined
  } as unknown as BrowserWindowLike & { listeners: Map<string, () => void> };
  return window;
}

describe("window state persistence", () => {
  it("ignores missing or out-of-range state so defaults stay 1280x800 / 800x600", () => {
    const file = tempFile();
    expect(readWindowState(file)).toBeNull();

    fs.writeFileSync(file, JSON.stringify({ width: 400, height: 300, maximized: true }));
    expect(readWindowState(file)).toBeNull();
  });

  it("restores validated bounds and saves the current bounds on close", () => {
    const file = tempFile();
    const state = { x: 40, y: 60, width: 1440, height: 900, maximized: false };
    writeWindowState(file, state);
    expect(readWindowState(file)).toEqual(state);

    const window = fakeWindow(state);
    const detach = attachWindowStatePersistence(window, file);
    window.listeners.get("close")?.();
    expect(readWindowState(file)).toEqual(state);
    detach();
  });
});
