import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { BrowserWindowLike } from "../types/electron";

export const DEFAULT_WINDOW_WIDTH = 1280;
export const DEFAULT_WINDOW_HEIGHT = 800;
export const MIN_WINDOW_WIDTH = 800;
export const MIN_WINDOW_HEIGHT = 600;

/** Small, versionless JSON file kept next to the other userData state files. */
const windowStateSchema = z.object({
  x: z.number().int().min(-100_000).max(100_000).optional(),
  y: z.number().int().min(-100_000).max(100_000).optional(),
  width: z.number().int().min(MIN_WINDOW_WIDTH).max(16_384),
  height: z.number().int().min(MIN_WINDOW_HEIGHT).max(16_384),
  maximized: z.boolean()
});

export type WindowState = z.infer<typeof windowStateSchema>;

/** Corrupt or out-of-range state is discarded so the app always opens usable. */
export function readWindowState(filePath: string): WindowState | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const parsed = windowStateSchema.safeParse(JSON.parse(fs.readFileSync(filePath, "utf8")));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writeWindowState(filePath: string, state: WindowState): void {
  const temporary = `${filePath}.tmp`;
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(temporary, JSON.stringify(state), { mode: 0o600 });
    fs.renameSync(temporary, filePath);
  } catch {
    // Window state is a convenience; never fail a window lifecycle on a write.
    try {
      if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    } catch {
      // Ignore cleanup failure.
    }
  }
}

function currentWindowState(window: BrowserWindowLike): WindowState | null {
  if (typeof window.getBounds !== "function" || window.isDestroyed()) return null;
  const bounds = window.getBounds();
  const parsed = windowStateSchema.safeParse({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    maximized: typeof window.isMaximized === "function" ? window.isMaximized() : false
  });
  return parsed.success ? parsed.data : null;
}

/** Debounced resize/move persistence plus an immediate save on window close. */
export function attachWindowStatePersistence(window: BrowserWindowLike, filePath: string): () => void {
  let timer: NodeJS.Timeout | null = null;

  const save = (): void => {
    const state = currentWindowState(window);
    if (state) writeWindowState(filePath, state);
  };

  const schedule = (): void => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      save();
    }, 300);
    if (typeof timer.unref === "function") timer.unref();
  };

  const flush = (): void => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    save();
  };

  window.on("resized", schedule);
  window.on("moved", schedule);
  window.on("close", flush);

  // Caller invokes this on `closed` (after destruction) to cancel any debounce.
  return () => {
    window.removeListener?.("resized", schedule);
    window.removeListener?.("moved", schedule);
    window.removeListener?.("close", flush);
    if (timer) clearTimeout(timer);
    timer = null;
  };
}
