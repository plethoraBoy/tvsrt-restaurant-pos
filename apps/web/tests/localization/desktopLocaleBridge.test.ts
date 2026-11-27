import { afterEach, describe, expect, it, vi } from "vitest";
import { applyWebLocale, syncDesktopLocale } from "@/lib/locale";

type DesktopBridge = { posDesktop?: { locale?: { set: (locale: string) => Promise<void> } } };

const originalPath = window.location.pathname;

describe("desktop locale bridge", () => {
  afterEach(() => {
    delete (window as Window & DesktopBridge).posDesktop;
    window.history.replaceState(null, "", originalPath);
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("mirrors immediate web switches into Electron without a reload", () => {
    const set = vi.fn().mockResolvedValue(undefined);
    (window as Window & DesktopBridge).posDesktop = { locale: { set } };

    const locale = applyWebLocale("ta");

    expect(locale).toBe("ta");
    expect(set).toHaveBeenCalledWith("ta");
    expect(localStorage.getItem("pos.locale")).toBe("ta");
    expect(window.location.pathname.startsWith("/ta")).toBe(true);
  });

  it("re-syncs the persisted renderer locale when the desktop shell starts", () => {
    const set = vi.fn().mockResolvedValue(undefined);
    (window as Window & DesktopBridge).posDesktop = { locale: { set } };

    syncDesktopLocale("en");

    expect(set).toHaveBeenCalledWith("en");
  });

  it("ignores a missing or failing bridge", () => {
    expect(() => syncDesktopLocale("ta")).not.toThrow();

    const set = vi.fn().mockRejectedValue(new Error("offline"));
    (window as Window & DesktopBridge).posDesktop = { locale: { set } };
    expect(() => syncDesktopLocale("ta")).not.toThrow();
  });
});
