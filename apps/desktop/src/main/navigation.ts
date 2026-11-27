import type { ShellLike, WebContentsLike } from "../types/electron";

export interface NavigationPolicy {
  allowedOrigins: string[];
  allowedFilePrefix?: string;
}

interface NavigateEvent {
  url: string;
  preventDefault(): void;
}

export function safeExternalUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return ["http:", "https:", "mailto:", "tel:"].includes(url.protocol);
  } catch {
    return false;
  }
}

export function isAllowedApplicationUrl(value: string, policy: NavigationPolicy): boolean {
  try {
    const url = new URL(value);
    if (url.protocol === "file:") {
      return Boolean(policy.allowedFilePrefix && value.startsWith(policy.allowedFilePrefix));
    }
    return ["http:", "https:"].includes(url.protocol) && policy.allowedOrigins.includes(url.origin);
  } catch {
    return false;
  }
}

/** Blocks renderer navigation and redirects external links to the OS browser. */
export function attachNavigationPolicy(
  webContents: WebContentsLike,
  shell: ShellLike,
  policy: NavigationPolicy
): void {
  webContents.on("will-navigate", (rawEvent) => {
    const event = rawEvent as NavigateEvent;
    if (isAllowedApplicationUrl(event.url, policy)) return;
    event.preventDefault();
    if (safeExternalUrl(event.url)) void shell.openExternal(event.url).catch(() => undefined);
  });

  webContents.setWindowOpenHandler(({ url }) => {
    if (safeExternalUrl(url) && !isAllowedApplicationUrl(url, policy)) {
      void shell.openExternal(url).catch(() => undefined);
    }
    return { action: "deny" };
  });

  webContents.session.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
}
