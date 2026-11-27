import { describe, expect, it, vi } from "vitest";
import { registerIpcHandlers } from "../src/main/ipc";
import {
  attachDesktopShortcuts,
  DESKTOP_SHORTCUT_BINDINGS,
  matchDesktopShortcut,
  type BeforeInputEventLike
} from "../src/main/shortcuts";
import { CHANNELS, EVENTS } from "../src/shared/channels";
import { shortcutBindingsSchema, shortcutEventSchema } from "../src/shared/contract";
import type { DesktopServices } from "../src/main/services";
import type { ElectronApi, WebContentsLike } from "../src/types/electron";

function createIpcHarness() {
  const handlers = new Map<string, (event: unknown, raw: unknown) => Promise<unknown>>();
  const ipcMain = {
    handle: (channel: string, listener: (event: unknown, raw: unknown) => Promise<unknown>) => {
      handlers.set(channel, listener);
    },
    removeHandler: () => undefined,
    on: () => undefined,
    removeListener: () => undefined
  };
  const electron = { ipcMain } as unknown as ElectronApi;
  const services = {
    getLocale: () => "en",
    setLocale: (locale: "en" | "ta") => locale
  } as unknown as DesktopServices;
  registerIpcHandlers(electron, services);
  return { handlers };
}

function keyEvent(overrides: Partial<BeforeInputEventLike> = {}): BeforeInputEventLike {
  return { type: "keyDown", key: "F2", isAutoRepeat: false, ...overrides };
}

describe("desktop shortcut channel", () => {
  it("validates shortcut descriptors and rejects unknown ids or malformed payloads", () => {
    const valid = shortcutEventSchema.safeParse({
      id: "print",
      key: "P",
      modifiers: ["ctrl"],
      at: "2026-01-01T00:00:00.000Z"
    });
    expect(valid.success).toBe(true);

    expect(shortcutEventSchema.safeParse({ id: "openDrawer", key: "F1", modifiers: [] }).success).toBe(false);
    expect(shortcutEventSchema.safeParse({ id: "print", key: "", modifiers: [] }).success).toBe(false);
    expect(
      shortcutEventSchema.safeParse({ id: "print", key: "P", modifiers: ["ctrl", "meta", "shift", "alt"] }).success
    ).toBe(false);
  });

  it("exposes only allowlisted bindings through a validated IPC handler", async () => {
    const { handlers } = createIpcHarness();
    const handler = handlers.get(CHANNELS.shortcutGetBindings);
    expect(handler).toBeTruthy();

    const result = (await handler?.({}, undefined)) as { ok: boolean; data?: unknown };
    expect(result.ok).toBe(true);
    expect(shortcutBindingsSchema.safeParse(result.data).success).toBe(true);
    expect(result.data).toEqual(DESKTOP_SHORTCUT_BINDINGS);
    expect(handlers.has("event:desktop-shortcut")).toBe(false);
  });

  it("maps native key events to the four POS shortcuts and ignores the rest", () => {
    expect(matchDesktopShortcut(keyEvent({ key: "F2" }))?.id).toBe("focusSearch");
    expect(matchDesktopShortcut(keyEvent({ key: "F9" }))?.id).toBe("pay");
    expect(matchDesktopShortcut(keyEvent({ key: "Escape" }))?.id).toBe("closeModal");
    expect(matchDesktopShortcut(keyEvent({ key: "p", control: true }))?.id).toBe("print");
    expect(matchDesktopShortcut(keyEvent({ key: "p", meta: true }))?.id).toBe("print");

    expect(matchDesktopShortcut(keyEvent({ key: "F5" }))).toBeNull();
    expect(matchDesktopShortcut(keyEvent({ key: "p", control: true, shift: true }))).toBeNull();
    expect(matchDesktopShortcut(keyEvent({ type: "keyUp", key: "F2" }))).toBeNull();
    expect(matchDesktopShortcut(keyEvent({ isAutoRepeat: true }))).toBeNull();
  });

  it("forwards serializable descriptors without leaking the raw input event", () => {
    let listener: ((raw: unknown) => void) | undefined;
    const webContents = {
      on: (event: string, fn: (raw: unknown) => void) => {
        if (event === "before-input-event") listener = fn;
      }
    } as unknown as WebContentsLike;
    const emit = vi.fn();
    const preventDefault = vi.fn();

    attachDesktopShortcuts(webContents, emit);
    listener?.(keyEvent({ key: "F9", preventDefault }));

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledTimes(1);
    const forwarded = emit.mock.calls[0]?.[0];
    expect(shortcutEventSchema.safeParse(forwarded).success).toBe(true);
    expect(forwarded).not.toHaveProperty("preventDefault");
    expect(forwarded).not.toHaveProperty("webContents");
    expect(EVENTS.desktopShortcut).toBe("event:desktop-shortcut");
  });
});
