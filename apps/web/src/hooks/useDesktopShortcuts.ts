"use client";

import { useEffect, useState } from "react";

/** Mirrors the validated descriptors emitted by the desktop main process. */
export interface DesktopShortcutEvent {
  id: "focusSearch" | "pay" | "closeModal" | "print";
  key: string;
  modifiers: string[];
  at: string;
}

interface DesktopSyncStatus {
  online: boolean;
  pending?: number;
}

interface DesktopBridge {
  shortcuts?: {
    onShortcut(listener: (event: DesktopShortcutEvent) => void): () => void;
  };
  sync?: {
    onStatus(listener: (status: DesktopSyncStatus) => void): () => void;
    getStatus?(): Promise<DesktopSyncStatus>;
    trigger?(): Promise<DesktopSyncStatus>;
  };
}

function getDesktopBridge(): DesktopBridge | null {
  if (typeof window === "undefined") return null;
  return (window as Window & { posDesktop?: DesktopBridge }).posDesktop ?? null;
}

function dispatchEscape(): void {
  const init: KeyboardEventInit = { key: "Escape", code: "Escape", bubbles: true, cancelable: true };
  // Radix and custom modals listen on document for a cancelable keydown.
  document.dispatchEvent(new KeyboardEvent("keydown", init));
  document.dispatchEvent(new KeyboardEvent("keyup", init));
}

/** F2 search, F9 pay, Esc close, Ctrl/Cmd+P print — all from main's allowlist. */
export function useDesktopShortcuts(): void {
  useEffect(() => {
    const bridge = getDesktopBridge()?.shortcuts;
    if (!bridge || typeof bridge.onShortcut !== "function") return;

    return bridge.onShortcut((event) => {
      if (!event || typeof event.id !== "string") return;
      switch (event.id) {
        case "focusSearch": {
          const target = document.querySelector<HTMLElement>("[data-pos-search]");
          if (!target) return;
          target.focus();
          if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
            target.select();
          }
          break;
        }
        case "pay": {
          const pay = document.querySelector<HTMLElement>("[data-pos-pay]");
          if (!pay || (pay instanceof HTMLButtonElement && pay.disabled)) return;
          pay.click();
          break;
        }
        case "closeModal":
          dispatchEscape();
          break;
        case "print":
          // Main already prevented the browser's default Ctrl/Cmd+P print, so
          // this is the single explicit print request.
          window.print();
          break;
      }
    });
  }, []);
}

export interface DesktopOfflineStatus {
  /** False until the desktop status channel reports a value. */
  available: boolean;
  online: boolean;
  pending: number;
}

/**
 * Renderer-visible offline state sourced only from the existing desktop sync
 * status IPC channel. No backend call is created here; browser-only sessions
 * simply leave the banner unavailable.
 */
export function useDesktopOfflineBanner(): DesktopOfflineStatus {
  const [status, setStatus] = useState<DesktopOfflineStatus>({
    available: false,
    online: true,
    pending: 0,
  });

  useEffect(() => {
    const sync = getDesktopBridge()?.sync;
    if (!sync || typeof sync.onStatus !== "function") return;

    let active = true;
    const apply = (next: DesktopSyncStatus): void => {
      if (!active) return;
      setStatus({
        available: true,
        online: next.online !== false,
        pending: typeof next.pending === "number" ? next.pending : 0,
      });
    };

    const unsubscribe = sync.onStatus(apply);
    if (typeof sync.getStatus === "function") {
      void sync.getStatus().then(apply, () => undefined);
    }
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    // Electron's main process has no DOM `online` event, so the renderer
    // forwards reconnects over the existing `sync:trigger` IPC channel. The
    // main-side listeners in sync.ts handle environments that do emit it.
    const sync = getDesktopBridge()?.sync;
    if (!sync || typeof sync.trigger !== "function") return;
    const onOnline = (): void => {
      void sync.trigger?.().catch(() => undefined);
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  return status;
}
