import { brandConfig } from "@restaurant-pos/brand";
import path from "node:path";
import type { ElectronApi } from "../types/electron";

/** Identity values sourced from the canonical brand configuration. */
export const APP_NAME = brandConfig.applicationName;
export const RESTAURANT_NAME = brandConfig.restaurantName;

export const BRAND_COLORS = {
  ...brandConfig.colors,
  windowBackgroundDark: brandConfig.colors.iconBackground,
  windowBackgroundLight: "#FFFFFF"
} as const;

/**
 * Resolves the bundled asset directory. In packaged builds electron-builder
 * copies `assets/` into `resources/assets`; in development it sits at the app root.
 */
export function assetsPath(electron?: Pick<ElectronApi, "app">): string {
  const processResources = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  if (electron?.app.isPackaged && processResources) {
    return path.join(processResources, "assets");
  }
  return path.join(__dirname, "..", "..", "assets");
}

/** Native icon used by BrowserWindow (ICO on Windows, PNG elsewhere). */
export function windowIconPath(electron?: Pick<ElectronApi, "app">): string {
  const file = process.platform === "win32" ? "app-icon.ico" : "app-icon-256.png";
  return path.join(assetsPath(electron), file);
}
