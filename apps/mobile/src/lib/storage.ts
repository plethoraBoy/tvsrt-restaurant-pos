/**
 * Web-safe JSON storage. Native builds resolve `storage.native.ts`, which uses
 * the SQLite-backed key/value store. On web, localStorage keeps the Expo web
 * preview usable without pulling in the SQLite web worker.
 */
import { reportStorageFailure } from "./storageErrors";

const memory = new Map<string, string>();

function localStore(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export async function readText(key: string): Promise<string | null> {
  try {
    return localStore()?.getItem(key) ?? memory.get(key) ?? null;
  } catch (error) {
    reportStorageFailure("read", key, error);
    return memory.get(key) ?? null;
  }
}

export async function writeText(key: string, value: string): Promise<void> {
  memory.set(key, value);
  try {
    localStore()?.setItem(key, value);
  } catch (error) {
    // Local memory remains available when browser storage is blocked.
    reportStorageFailure("write", key, error);
  }
}

export async function readJson<T>(key: string, fallback: T): Promise<T> {
  const raw = await readText(key);
  try {
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function writeJson<T>(key: string, value: T): Promise<void> {
  await writeText(key, JSON.stringify(value));
}

export async function removeKey(key: string): Promise<void> {
  memory.delete(key);
  try {
    localStore()?.removeItem(key);
  } catch (error) {
    reportStorageFailure("remove", key, error);
  }
}
