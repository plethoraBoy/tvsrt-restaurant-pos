import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { APP_NAME, BRAND_COLORS, windowIconPath } from "./brand";
import { registerIpcHandlers } from "./ipc";
import { createServices, type DesktopServices } from "./services";
import { createMainWindow } from "./window";
import { createWindowController } from "./window-controller";
import { WebAppLoader, type WebAppResolution } from "./web-loader";
import { loadElectron } from "../types/electron";

const electron = loadElectron();
const APP_USER_MODEL_ID = "com.skyview.pos.desktop";
// Must be called before app.whenReady(). Renderer preloads already run sandboxed;
// this also sandboxes utility/child processes created by the main process.
electron.app.enableSandbox?.();
// Keep the native app identity (title bar, taskbar grouping, About info) on brand.
electron.app.name = APP_NAME;
// Windows uses the App User Model ID for taskbar grouping, jump lists and
// notification attribution. It must be set before the ready event.
electron.app.setAppUserModelId?.(APP_USER_MODEL_ID);
// Electron-managed log directory (userData/logs on Windows/Linux).
try {
  electron.app.setAppLogsPath?.();
} catch {
  // Logging must never prevent startup.
}

let services: DesktopServices | null = null;
let resolution: WebAppResolution | null = null;
let quitting = false;
let crashReloads = 0;

function installRendererCsp(): void {
  const webRequest = electron.session?.defaultSession.webRequest;
  if (!webRequest) return;
  const csp = [
    "default-src 'self'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data: https:",
    // API/socket traffic is same-origin through the Next `/api` rewrite; the
    // loopback entries cover the dev web server and the managed local backend.
    "connect-src 'self' http://127.0.0.1:3000 http://127.0.0.1:4000 ws://127.0.0.1:4000 https://skyview-all-api.onrender.com wss://skyview-all-api.onrender.com",
  ].join("; ");
  webRequest.onHeadersReceived(
    { urls: ["http://localhost:*/*", "http://127.0.0.1:*/*", "file:///*"] },
    (details, callback) => {
      const headers = { ...(details.responseHeaders ?? {}) };
      const key = Object.keys(headers).find((name) => name.toLowerCase() === "content-security-policy");
      if (key) headers[key] = csp;
      else headers["Content-Security-Policy"] = csp;
      callback({ responseHeaders: headers });
    }
  );
}

function logAppEvent(event: string, details: Record<string, unknown> = {}): void {
  const line = JSON.stringify({
    at: new Date().toISOString(),
    event,
    version: electron.app.getVersion(),
    packaged: electron.app.isPackaged,
    ...details,
  });
  console.log(`[desktop] ${line}`);
  try {
    fs.appendFileSync(path.join(electron.app.getPath("logs"), "desktop.log"), `${line}\n`);
  } catch {
    // Native logging is best-effort; the console line remains available.
  }
}

const windowController = createWindowController({
  isReady: () => Boolean(services),
  create: () => createMainWindow(electron, services as DesktopServices, resolution ?? errorResolution()),
  onError: (error) => console.error("[desktop] window creation failed:", error)
});

function resourcesPath(): string {
  const processResources = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  return electron.app.isPackaged && processResources
    ? processResources
    : path.join(__dirname, "..", "..", "resources");
}

function errorResolution(): WebAppResolution {
  const root = resourcesPath();
  return {
    url: pathToFileURL(path.join(root, "error.html")).toString(),
    allowedOrigins: [],
    allowedFilePrefix: pathToFileURL(`${root}${path.sep}`).toString(),
    dispose: () => undefined
  };
}

async function openWindow(): Promise<void> {
  await windowController.open();
}

/** Last-resort visible failure: never leave a running main process with no window. */
function showFatalError(error: unknown): void {
  logAppEvent("startup-failed", { error: String(error) });
  try {
    const window = new electron.BrowserWindow({
      width: 900,
      height: 620,
      show: false,
      backgroundColor: BRAND_COLORS.windowBackgroundLight,
      title: APP_NAME,
      icon: windowIconPath(electron),
      webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true }
    });
    window.once("ready-to-show", () => {
      if (!window.isDestroyed()) {
        window.show();
        window.focus();
      }
    });
    void window.loadFile(path.join(resourcesPath(), "error.html")).catch(() => undefined);
  } catch (windowError) {
    console.error("[desktop] fatal error window failed:", windowError);
  }
}

electron.app.on("second-instance", (_event, argv) => {
  logAppEvent("second-instance", { argvCount: Array.isArray(argv) ? argv.length : 0 });
  electron.app.focus?.();
  const window = windowController.current();
  if (window && !window.isDestroyed()) {
    if (window.isMaximized?.()) window.unmaximize?.();
    window.show();
    window.focus();
  }
});

const hasLock = electron.app.requestSingleInstanceLock();

if (!hasLock) {
  electron.app.quit();
} else {
  electron.app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion");

  void electron.app.whenReady().then(async () => {
    logAppEvent("ready", {
      appPath: electron.app.getAppPath?.() ?? resourcesPath(),
      userData: electron.app.getPath("userData"),
    });
    installRendererCsp();
    try {
      // This awaits the managed backend's health check so the bundled Next
      // server always starts with a live `/api` upstream.
      services = await createServices({
        electron,
        env: process.env,
        userDataPath: electron.app.getPath("userData"),
        resourcesPath: resourcesPath()
      });

      electron.nativeTheme.themeSource = services.startup.theme;
      registerIpcHandlers(electron, services);

      const loader = services.webLoader ?? new WebAppLoader({
        isPackaged: electron.app.isPackaged,
        config: services.startup,
        resourcesPath: resourcesPath(),
        env: process.env
      });
      try {
        resolution = await loader.resolve();
      } catch (error) {
        console.error("[desktop] web application resolution failed:", error);
        resolution = errorResolution();
      }

      await openWindow();
      services.updater.initialize();
    } catch (error) {
      console.error("[desktop] startup failed:", error);
      showFatalError(error);
    }
  });

  electron.app.on("activate", () => {
    void openWindow();
  });

  electron.app.on("window-all-closed", () => {
    if (process.platform !== "darwin") electron.app.quit();
  });

  electron.app.on("render-process-gone", (_event, webContents, details) => {
    logAppEvent("render-process-gone", {
      url:
        typeof (webContents as { getURL?: () => string } | undefined)?.getURL === "function"
          ? (webContents as { getURL: () => string }).getURL()
          : undefined,
      reason: (details as { reason?: unknown } | undefined)?.reason,
      exitCode: (details as { exitCode?: unknown } | undefined)?.exitCode,
      reloads: crashReloads,
    });
    // Rebuild at most twice; a third crash is likely a bad bundle, not a
    // transient renderer fault, so leave the error visible instead of looping.
    if (!quitting && crashReloads < 2) {
      crashReloads += 1;
      setTimeout(() => {
        if (!quitting) void openWindow();
      }, 500);
    }
  });

  electron.app.on("browser-window-created", () => {
    crashReloads = 0;
  });

  electron.app.on("child-process-gone", (_event, details) => {
    logAppEvent("child-process-gone", {
      type: (details as { type?: unknown } | undefined)?.type,
      reason: (details as { reason?: unknown } | undefined)?.reason,
      exitCode: (details as { exitCode?: unknown } | undefined)?.exitCode,
    });
  });

  electron.app.on("before-quit", (event) => {
    if (quitting) return;
    quitting = true;
    logAppEvent("before-quit", {
      pending: services?.sync.status().pending ?? 0,
    });
    const preventDefault = (event as { preventDefault?: () => void } | undefined)?.preventDefault;
    preventDefault?.call(event);
    // Flush queued offline writes before disposal, but never hold the terminal
    // hostage when the backend is unreachable.
    const flush = services?.sync.flush() ?? Promise.resolve();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, 5_000);
    });
    void Promise.race([flush, deadline])
      .catch((error) => logAppEvent("quit-flush-failed", { error: String(error) }))
      .finally(() => {
        if (timer) clearTimeout(timer);
        services?.dispose();
        resolution?.dispose();
        electron.app.quit();
      });
  });
}
