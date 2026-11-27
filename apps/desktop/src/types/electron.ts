/**
 * Narrow structural typings for the small Electron surface used by this app.
 * Keeping them local lets `typecheck` run even when the optional Electron
 * package has not been installed in the current workspace.
 */

export type ElectronEventListener = (...args: unknown[]) => void;

export interface IpcMainLike {
  handle(channel: string, listener: (event: unknown, ...args: unknown[]) => unknown | Promise<unknown>): void;
  removeHandler(channel: string): void;
  on(channel: string, listener: (event: unknown, ...args: unknown[]) => void): void;
  removeListener(channel: string, listener: (event: unknown, ...args: unknown[]) => void): void;
}

export interface IpcRendererLike {
  invoke(channel: string, ...args: unknown[]): Promise<unknown>;
  send(channel: string, ...args: unknown[]): void;
  on(channel: string, listener: (event: unknown, ...args: unknown[]) => void): void;
  removeListener(channel: string, listener: (event: unknown, ...args: unknown[]) => void): void;
}

export interface ContextBridgeLike {
  exposeInMainWorld(key: string, api: Record<string, unknown>): void;
}

export interface WebContentsLike {
  getURL(): string;
  send(channel: string, payload?: unknown): void;
  on(event: string, listener: ElectronEventListener): void;
  setWindowOpenHandler(handler: (details: { url: string }) => { action: "deny" | "allow" }): void;
  print(options: Record<string, unknown>, callback?: (success: boolean) => void): void;
  session: {
    setPermissionRequestHandler(
      handler: (webContents: unknown, permission: string, callback: (allowed: boolean) => void, details: unknown) => void
    ): void;
  };
}

export interface BrowserWindowOptions {
  width?: number;
  height?: number;
  x?: number;
  y?: number;
  minWidth?: number;
  minHeight?: number;
  show?: boolean;
  fullscreen?: boolean;
  title?: string;
  icon?: string;
  backgroundColor?: string;
  webPreferences?: Record<string, unknown>;
}

export interface BrowserWindowLike {
  webContents: WebContentsLike;
  loadURL(url: string, options?: { waitUntil?: "load" | "domready" | "networkidle0" }): Promise<void>;
  loadFile(filePath: string): Promise<void>;
  show(): void;
  focus(): void;
  setFullScreen?(fullscreen: boolean): void;
  maximize?(): void;
  unmaximize?(): void;
  isMaximized?(): boolean;
  getBounds?(): { x: number; y: number; width: number; height: number };
  setBounds?(bounds: { x: number; y: number; width: number; height: number }): void;
  isDestroyed(): boolean;
  destroy(): void;
  setTitle(title: string): void;
  once(event: string, listener: ElectronEventListener): void;
  on(event: string, listener: ElectronEventListener): void;
  removeListener?(event: string, listener: ElectronEventListener): void;
}

export interface BrowserWindowConstructor {
  new (options: BrowserWindowOptions): BrowserWindowLike;
  getFocusedWindow(): BrowserWindowLike | null;
  getAllWindows(): BrowserWindowLike[];
}

export interface AppLike {
  isPackaged: boolean;
  name: string;
  whenReady(): Promise<void>;
  getPath(name: "userData" | "resourcesPath" | "logs"): string;
  getAppPath?(): string;
  getVersion(): string;
  getName?(): string;
  focus?(): void;
  setAppUserModelId?(id: string): void;
  setAppLogsPath?(path?: string): void;
  enableSandbox?(): void;
  on(event: string, listener: ElectronEventListener): void;
  requestSingleInstanceLock(additionalData?: unknown): boolean;
  quit(): void;
  commandLine: {
    appendSwitch(switchName: string, value?: string): void;
  };
}

export interface ShellLike {
  openExternal(url: string): Promise<void>;
}

export interface FetchResponseLike {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  text(): Promise<string>;
  headers: { get(name: string): string | null };
}

export interface FetchInitLike {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  signal?: unknown;
}

export interface NetLike {
  isOnline(): boolean;
  fetch?(url: string, init?: FetchInitLike): Promise<FetchResponseLike>;
}

export interface NativeThemeLike {
  themeSource: "system" | "light" | "dark";
}

export interface SafeStorageLike {
  isEncryptionAvailable(): boolean;
  encryptString(value: string): Buffer;
  decryptString(value: Buffer): string;
}

export interface WebRequestLike {
  onHeadersReceived(
    filter: { urls: string[] },
    listener: (details: { responseHeaders?: Record<string, string | string[]> }, callback: (response: { responseHeaders?: Record<string, string | string[]> }) => void) => void,
  ): void;
}

export interface ElectronApi {
  app: AppLike;
  BrowserWindow: BrowserWindowConstructor;
  session?: { defaultSession: { webRequest: WebRequestLike } };
  contextBridge: ContextBridgeLike;
  ipcMain: IpcMainLike;
  ipcRenderer: IpcRendererLike;
  shell: ShellLike;
  net: NetLike;
  nativeTheme: NativeThemeLike;
  safeStorage: SafeStorageLike;
}

/** Loads Electron through CommonJS so the compiled bundles work in sandboxed preloads. */
export function loadElectron(): ElectronApi {
  return require("electron") as ElectronApi;
}
