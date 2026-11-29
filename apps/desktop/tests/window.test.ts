import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createMainWindow, terminalStartUrl } from "../src/main/window";
import { createWindowController } from "../src/main/window-controller";
import type { DesktopServices } from "../src/main/services";
import type { WebAppResolution } from "../src/main/web-loader";
import type {
  BrowserWindowConstructor,
  BrowserWindowLike,
  BrowserWindowOptions,
  ElectronApi
} from "../src/types/electron";

interface FakeWindow extends BrowserWindowLike {
  options: BrowserWindowOptions;
  listeners: Map<string, () => void>;
}

function renderWindow(options: BrowserWindowOptions): FakeWindow {
  let destroyed = false;
  const listeners = new Map<string, () => void>();
  return {
    options,
    listeners,
    webContents: {
      getURL: () => "",
      send: vi.fn(),
      on: vi.fn(),
      setWindowOpenHandler: vi.fn(),
      print: vi.fn(),
      session: { setPermissionRequestHandler: vi.fn() }
    },
    loadURL: vi.fn().mockResolvedValue(undefined),
    loadFile: vi.fn().mockResolvedValue(undefined),
    show: vi.fn(),
    focus: vi.fn(),
    setFullScreen: vi.fn(),
    isDestroyed: () => destroyed,
    destroy: () => {
      destroyed = true;
    },
    setTitle: vi.fn(),
    once: (event: string, listener: () => void) => {
      listeners.set(event, listener);
    },
    on: (event: string, listener: () => void) => {
      listeners.set(event, listener);
    }
  } as unknown as FakeWindow;
}

function simpleWindow() {
  let destroyed = false;
  return {
    isDestroyed: () => destroyed,
    destroy: () => {
      destroyed = true;
    },
    show: vi.fn(),
    focus: vi.fn(),
    on: vi.fn(),
    once: vi.fn()
  } as unknown as BrowserWindowLike;
}

function fakeElectron(): { electron: ElectronApi; windows: FakeWindow[] } {
  const windows: FakeWindow[] = [];
  const BrowserWindow = function (this: unknown, options: BrowserWindowOptions) {
    const instance = renderWindow(options);
    windows.push(instance);
    return instance;
  } as unknown as BrowserWindowConstructor;
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "pos-window-test-"));
  const electron = {
    BrowserWindow,
    app: { isPackaged: false, getPath: () => userData },
    shell: { openExternal: vi.fn().mockResolvedValue(undefined) }
  } as unknown as ElectronApi;
  return { electron, windows };
}

function fakeServices(fullscreen = true): DesktopServices {
  return {
    startup: { theme: "light", fullscreen },
    preferences: { get: () => ({ appearance: "system", locale: "en" as const }) }
  } as unknown as DesktopServices;
}

const resolution: WebAppResolution = {
  url: "http://127.0.0.1:4310",
  allowedOrigins: ["http://127.0.0.1:4310"],
  dispose: () => undefined
};

describe("terminal startup URL", () => {
  it("opens the localized POS route with the terminal marker", () => {
    expect(terminalStartUrl("http://127.0.0.1:3000/", "en")).toBe(
      "http://127.0.0.1:3000/en/pos?terminal=1"
    );
    expect(terminalStartUrl("http://localhost:3000/dashboard", "ta")).toBe(
      "http://localhost:3000/ta/pos?terminal=1"
    );
  });

  it("keeps a static renderer on its entry file and adds the terminal marker", () => {
    expect(terminalStartUrl("file:///C:/web/index.html", "en")).toBe(
      "file:///C:/web/index.html?terminal=1"
    );
  });
});

describe("main window lifecycle", () => {
  it("applies fullscreen after ready-to-show and skips destroyed windows", async () => {
    const { electron, windows } = fakeElectron();
    const window = await createMainWindow(electron, fakeServices(true), resolution);
    const ready = windows[0]?.listeners.get("ready-to-show");
    expect(ready).toBeTruthy();

    ready?.();
    expect(window.setFullScreen).toHaveBeenCalledWith(true);
    expect(window.show).toHaveBeenCalledTimes(1);
    expect(window.loadURL).toHaveBeenCalledWith("http://127.0.0.1:4310/en/pos?terminal=1");
    expect(windows[0]?.options.fullscreen).toBeUndefined();

    window.destroy();
    ready?.();
    expect(window.show).toHaveBeenCalledTimes(1);
  });

  it("serializes concurrent opens so only one window is created", async () => {
    const pending: { resolve?: (window: BrowserWindowLike) => void } = {};
    const create = vi.fn(
      () =>
        new Promise<BrowserWindowLike>((resolve) => {
          pending.resolve = resolve;
        }),
    );
    const controller = createWindowController({ isReady: () => true, create });
    const first = controller.open();
    const second = controller.open();
    expect(create).toHaveBeenCalledTimes(1);

    pending.resolve?.(simpleWindow());
    await Promise.all([first, second]);
    expect(controller.current()).toBeTruthy();
  });

  it("focuses the existing window on a later open", async () => {
    const window = simpleWindow();
    const controller = createWindowController({
      isReady: () => true,
      create: async () => window
    });
    await controller.open();
    await controller.open();
    expect(window.show).toHaveBeenCalledTimes(1);
    expect(window.focus).toHaveBeenCalledTimes(1);
  });
});
