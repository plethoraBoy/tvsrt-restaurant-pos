import * as SecureStore from "expo-secure-store";

const DEVICE_ID_KEY = "skyview_pos_device_id";

function generateId(): string {
  return `pos-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** Stable installation ID used by backend floor-staff device registration. */
let deviceId = generateId();

export function getDeviceId(): string {
  return deviceId;
}

/** Load or persist the device ID; safe to call during boot hydration. */
export async function hydrateDeviceId(): Promise<string> {
  try {
    const stored = await SecureStore.getItemAsync(DEVICE_ID_KEY);
    if (stored?.trim()) {
      deviceId = stored.trim();
      return deviceId;
    }
    await SecureStore.setItemAsync(DEVICE_ID_KEY, deviceId);
  } catch {
    // Keep the in-memory ID when secure storage is unavailable.
  }
  return deviceId;
}

export const DEVICE_ID_HEADER = "X-Device-Id";

export function applyDeviceHeader(headers?: HeadersInit | null, id = deviceId): Headers {
  const next = new Headers(headers ?? undefined);
  next.set(DEVICE_ID_HEADER, id);
  return next;
}
