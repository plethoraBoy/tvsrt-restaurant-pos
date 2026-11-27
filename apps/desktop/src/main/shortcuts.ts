import {
  shortcutBindingsSchema,
  shortcutEventSchema,
  type ShortcutBinding,
  type ShortcutEvent,
  type ShortcutModifier
} from "../shared/contract";
import type { WebContentsLike } from "../types/electron";

/**
 * The only keys the native shell is allowed to forward. Ctrl and Cmd are
 * separate bindings so macOS and Win/Linux share the same descriptor contract.
 */
export const DESKTOP_SHORTCUT_BINDINGS: ShortcutBinding[] = shortcutBindingsSchema.parse([
  { id: "focusSearch", key: "F2", modifiers: [] },
  { id: "pay", key: "F9", modifiers: [] },
  { id: "closeModal", key: "Escape", modifiers: [] },
  { id: "print", key: "P", modifiers: ["ctrl"] },
  { id: "print", key: "P", modifiers: ["meta"] }
]);

/** Narrow view of Electron's `before-input-event` payload. */
export interface BeforeInputEventLike {
  type?: string;
  key?: string;
  control?: boolean;
  meta?: boolean;
  shift?: boolean;
  alt?: boolean;
  isAutoRepeat?: boolean;
  preventDefault?: () => void;
}

/**
 * Maps a native key event to a validated, serializable shortcut descriptor.
 * Unknown keys, modifiers and auto-repeats are ignored so the renderer never
 * receives an Electron event object or an unsolicited command.
 */
export function matchDesktopShortcut(input: BeforeInputEventLike): ShortcutEvent | null {
  if (input.isAutoRepeat) return null;
  if (input.type && input.type !== "keyDown" && input.type !== "rawKeyDown") return null;

  const key = typeof input.key === "string" ? input.key : "";
  if (!key) return null;

  const modifiers: ShortcutModifier[] = [];
  if (input.control) modifiers.push("ctrl");
  if (input.meta) modifiers.push("meta");
  if (input.shift) modifiers.push("shift");
  if (input.alt) modifiers.push("alt");

  const binding = DESKTOP_SHORTCUT_BINDINGS.find(
    (candidate) =>
      candidate.key.toLowerCase() === key.toLowerCase() &&
      candidate.modifiers.length === modifiers.length &&
      candidate.modifiers.every((modifier) => modifiers.includes(modifier))
  );
  if (!binding) return null;

  const parsed = shortcutEventSchema.safeParse({ ...binding, at: new Date().toISOString() });
  return parsed.success ? parsed.data : null;
}

/** Attaches one window-scoped listener; `emit` must be the validated IPC broadcast. */
export function attachDesktopShortcuts(
  webContents: WebContentsLike,
  emit: (event: ShortcutEvent) => void
): void {
  webContents.on("before-input-event", (raw: unknown) => {
    const input = (raw ?? {}) as BeforeInputEventLike;
    const shortcut = matchDesktopShortcut(input);
    if (!shortcut) return;
    if (typeof input.preventDefault === "function") input.preventDefault();
    emit(shortcut);
  });
}
