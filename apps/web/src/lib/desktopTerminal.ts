/**
 * Terminal mode is only valid when the Electron preload bridge is present.
 * A URL marker alone must never hide the browser shell.
 */
export function isDesktopTerminalRequest(): boolean {
  if (typeof window === "undefined") return false;
  const bridge = (window as Window & { posDesktop?: unknown }).posDesktop;
  return Boolean(bridge) && new URLSearchParams(window.location.search).get("terminal") === "1";
}
