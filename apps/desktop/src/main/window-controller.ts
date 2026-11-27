import type { BrowserWindowLike } from "../types/electron";

export interface WindowControllerOptions {
  /** Services must exist before any window can be created. */
  isReady(): boolean;
  create(): Promise<BrowserWindowLike>;
  onError?(error: unknown): void;
}

export interface WindowController {
  open(): Promise<void>;
  current(): BrowserWindowLike | null;
}

/**
 * Serializes main-window creation so a second-instance/activate event arriving
 * during an in-flight load cannot open a duplicate window or clear the
 * reference to a newer one from an older window's `closed` event.
 */
export function createWindowController(options: WindowControllerOptions): WindowController {
  let current: BrowserWindowLike | null = null;
  let opening: Promise<void> | null = null;

  async function open(): Promise<void> {
    if (!options.isReady()) return;
    if (opening) return opening;
    if (current && !current.isDestroyed()) {
      current.show();
      current.focus();
      return;
    }

    const task = (async () => {
      try {
        const created = await options.create();
        if (current && current !== created && !current.isDestroyed()) {
          if (!created.isDestroyed()) created.destroy();
          return;
        }
        current = created;
        created.on("closed", () => {
          if (current === created) current = null;
        });
        if (created.isDestroyed()) current = null;
      } catch (error) {
        options.onError?.(error);
      }
    })();

    opening = task;
    try {
      await task;
    } finally {
      if (opening === task) opening = null;
    }
  }

  return { open, current: () => current };
}
