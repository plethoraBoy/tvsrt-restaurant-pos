import Storage from "expo-sqlite/kv-store";
import { reportStorageFailure } from "./storageErrors";

/** Async JSON helpers over the SDK 58 documented SQLite-backed key-value store. */
export async function readText(key: string): Promise<string | null> {
  try {
    return await Storage.getItem(key);
  } catch (error) {
    reportStorageFailure("read", key, error);
    return null;
  }
}

export async function writeText(key: string, value: string): Promise<void> {
  try {
    await Storage.setItem(key, value);
  } catch (error) {
    // Storage may be unavailable; in-memory state still works.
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
  try {
    await Storage.removeItem(key);
  } catch (error) {
    reportStorageFailure("remove", key, error);
  }
}
