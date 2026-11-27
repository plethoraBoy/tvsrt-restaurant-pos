import { translate, type Locale } from "@restaurant-pos/shared";

/** Admin-backend copy is resolved from the shared EN/TA catalogs. */
export function backendMessage(
  locale: Locale,
  key: string,
  params: Record<string, string | number> = {},
): string {
  const path = `adminBackend.${key}`;
  const message = translate(locale, path, params);
  return message === path ? key : message;
}

const SERVER_RESULT_KEYS: Record<string, string> = {
  "Server control is disabled in production.": "adminBackend.server.disabled",
  "Backend is already running.": "server.alreadyRunning",
  "Backend started.": "server.started",
  "Backend is starting. Check the log if it does not come online shortly.": "server.starting",
  "This server was not started from the admin panel.": "server.notManaged",
  "Backend stopped.": "server.stopped",
};

/** Maps development route-handler text to catalog messages. */
export function serverResultMessage(
  locale: Locale,
  message: string,
  translateKey: (key: string) => string,
): string {
  const key = SERVER_RESULT_KEYS[message];
  if (!key) return translateKey("server.actionError");
  return key.startsWith("adminBackend.") ? translateKey(key) : backendMessage(locale, key);
}
