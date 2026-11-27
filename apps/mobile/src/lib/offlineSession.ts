import { readJson, writeJson } from "./storage";

const OFFLINE_SESSION_KEY = "pos.offline-session.v1";

export function readOfflineSession(): Promise<boolean> {
  return readJson<boolean>(OFFLINE_SESSION_KEY, false);
}

export function writeOfflineSession(enabled: boolean): Promise<void> {
  return writeJson(OFFLINE_SESSION_KEY, enabled);
}
