import path from "node:path";
import { APP_NAME, BRAND_COLORS, windowIconPath } from "./brand";
import { resolveErrorPageLocale, writeErrorPage } from "./error-page";
import { attachNavigationPolicy } from "./navigation";
import type { DesktopServices } from "./services";
import { attachDesktopShortcuts } from "./shortcuts";
import type { BrowserWindowLike, ElectronApi } from "../types/electron";
import {
  attachWindowStatePersistence,
  DEFAULT_WINDOW_HEIGHT,
  DEFAULT_WINDOW_WIDTH,
  MIN_WINDOW_HEIGHT,
  MIN_WINDOW_WIDTH,
  readWindowState
} from "./window-bounds";
import { EVENTS } from "../shared/channels";
import type { WebAppResolution } from "./web-loader";

function errorPagePath(electron: ElectronApi): string {
  const processResources = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  return electron.app.isPackaged && processResources
    ? path.join(processResources, "error.html")
    : path.join(__dirname, "..", "..", "resources", "error.html");
}

/**
 * The desktop app is a POS terminal, not a general browser window. The marker
 * is only honoured by the renderer when the preload bridge is also present.
 */
export function terminalStartUrl(url: string, locale: string): string {
  const parsed = new URL(url);
  if (parsed.protocol === "file:") {
    parsed.searchParams.set("terminal", "1");
    parsed.hash = "";
    return parsed.toString();
  }
  parsed.pathname = `/${locale === "ta" ? "ta" : "en"}/pos`;
  parsed.search = "?terminal=1";
  parsed.hash = "";
  return parsed.toString();
}

export async function createMainWindow(
  electron: ElectronApi,
  services: DesktopServices,
  resolution: WebAppResolution
): Promise<BrowserWindowLike> {
  const locale = resolveErrorPageLocale(services.preferences.get().locale);
  const boundsFile = path.join(electron.app.getPath("userData"), "window-state.json");
  const savedBounds = readWindowState(boundsFile);
  const window = new electron.BrowserWindow({
    width: savedBounds?.width ?? DEFAULT_WINDOW_WIDTH,
    height: savedBounds?.height ?? DEFAULT_WINDOW_HEIGHT,
    ...(savedBounds?.x !== undefined ? { x: savedBounds.x } : {}),
    ...(savedBounds?.y !== undefined ? { y: savedBounds.y } : {}),
    minWidth: MIN_WINDOW_WIDTH,
    minHeight: MIN_WINDOW_HEIGHT,
    show: false,
    backgroundColor:
      services.startup.theme === "dark" ? BRAND_COLORS.windowBackgroundDark : BRAND_COLORS.windowBackgroundLight,
    title: APP_NAME,
    icon: windowIconPath(electron),
    webPreferences: {
      preload: path.join(__dirname, "..", "preload", "index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      devTools: !electron.app.isPackaged,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      experimentalFeatures: false,
      spellcheck: false,
      partition: "persist:restaurant-pos"
    }
  });

  attachNavigationPolicy(window.webContents, electron.shell, {
    allowedOrigins: resolution.allowedOrigins,
    ...(resolution.allowedFilePrefix ? { allowedFilePrefix: resolution.allowedFilePrefix } : {})
  });

  // Native keys become validated, serializable descriptors on an allowlisted
  // event channel. No Electron API or raw key event crosses the contextBridge.
  attachDesktopShortcuts(window.webContents, (event) => services.broadcast(EVENTS.desktopShortcut, event));

  const detachWindowState = attachWindowStatePersistence(window, boundsFile);
  window.on("closed", detachWindowState);

  // Apply fullscreen after the window is ready: setting it at construction can
  // race the native window on some platforms, and a destroyed window must not
  // be shown from this lifecycle callback.
  window.once("ready-to-show", () => {
    if (window.isDestroyed()) return;
    try {
      window.setFullScreen?.(services.startup.fullscreen);
      if (!services.startup.fullscreen && savedBounds?.maximized) window.maximize?.();
    } catch {
      // The window is still usable in windowed mode if fullscreen is rejected.
    }
    window.show();
    window.focus();
  });

  try {
    await window.loadURL(terminalStartUrl(resolution.url, locale));
  } catch {
    if (window.isDestroyed()) return window;
    const localizedPage = writeErrorPage(
      electron.app.getPath("userData"),
      locale,
      "http://localhost:3000"
    );
    await window.loadFile(localizedPage).catch(() => {
      if (window.isDestroyed()) return undefined;
      return window.loadFile(errorPagePath(electron)).catch(() => undefined);
    });
  }

  return window;
}
