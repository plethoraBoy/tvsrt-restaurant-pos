import { resolveLocale, translate, type Locale } from "@restaurant-pos/shared";
import type { UpdateStatusView } from "../shared/contract";

interface UpdaterHandle {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  setFeedURL(url: string): void;
  checkForUpdates(): Promise<unknown>;
  downloadUpdate(): Promise<unknown>;
  quitAndInstall(): void;
  on(event: string, listener: (payload?: unknown) => void): void;
}

export interface AppUpdaterOptions {
  enabled: boolean;
  isPackaged: boolean;
  feedUrl?: string;
  locale?: Locale;
  onStatus: (status: UpdateStatusView) => void;
}

/** Optional electron-updater wrapper. Missing/broken updater never blocks app startup. */
export class AppUpdater {
  private updater: UpdaterHandle | null = null;
  private status: UpdateStatusView = { status: "disabled" };
  private locale: Locale;
  private messageKey?: string;

  constructor(private readonly options: AppUpdaterOptions) {
    this.locale = resolveLocale(options.locale);
  }

  private publish(next: UpdateStatusView, messageKey?: string): UpdateStatusView {
    this.status = next;
    this.messageKey = messageKey ?? (next.message ? this.messageKey : undefined);
    this.options.onStatus(next);
    return next;
  }

  setLocale(locale: Locale): void {
    this.locale = resolveLocale(locale);
    if (this.messageKey) {
      this.publish(
        { ...this.status, message: translate(this.locale, this.messageKey) },
        this.messageKey,
      );
    }
  }

  initialize(): void {
    if (!this.options.enabled || !this.options.isPackaged) {
      this.publish(
        { status: "disabled", message: translate(this.locale, "desktop.updater.disabled") },
        "desktop.updater.disabled",
      );
      return;
    }
    try {
      const module = require("electron-updater") as { autoUpdater: UpdaterHandle };
      const updater = module.autoUpdater;
      updater.autoDownload = false;
      updater.autoInstallOnAppQuit = false;
      if (this.options.feedUrl) updater.setFeedURL(this.options.feedUrl);

      updater.on("checking-for-update", () => this.publish({ status: "checking" }));
      updater.on("update-not-available", () => this.publish({ status: "not-available" }));
      updater.on("update-available", (payload) => {
        const version =
          typeof payload === "object" && payload !== null && "version" in payload
            ? String((payload as { version: unknown }).version)
            : undefined;
        this.publish({ status: "available", ...(version ? { version } : {}) });
      });
      updater.on("download-progress", () => this.publish({ status: "downloading" }));
      updater.on("update-downloaded", (payload) => {
        const version =
          typeof payload === "object" && payload !== null && "version" in payload
            ? String((payload as { version: unknown }).version)
            : undefined;
        this.publish({ status: "downloaded", ...(version ? { version } : {}) });
      });
      updater.on("error", () => {
        this.publish(
          { status: "error", message: translate(this.locale, "desktop.updater.error") },
          "desktop.updater.error",
        );
      });

      this.updater = updater;
      void this.check();
    } catch {
      this.publish(
        { status: "error", message: translate(this.locale, "desktop.updater.unavailable") },
        "desktop.updater.unavailable",
      );
    }
  }

  getStatus(): UpdateStatusView {
    return this.status;
  }

  async check(): Promise<UpdateStatusView> {
    if (!this.updater) return this.status;
    try {
      await this.updater.checkForUpdates();
      return this.status;
    } catch {
      return this.publish(
        { status: "error", message: translate(this.locale, "desktop.updater.checkFailed") },
        "desktop.updater.checkFailed",
      );
    }
  }

  async download(): Promise<UpdateStatusView> {
    if (!this.updater) return this.status;
    try {
      this.publish({ status: "downloading" });
      await this.updater.downloadUpdate();
      return this.status;
    } catch {
      return this.publish(
        { status: "error", message: translate(this.locale, "desktop.updater.downloadFailed") },
        "desktop.updater.downloadFailed",
      );
    }
  }

  install(): void {
    if (!this.updater) return;
    try {
      this.updater.quitAndInstall();
    } catch {
      // Ignore install failures; the app remains usable.
    }
  }
}
