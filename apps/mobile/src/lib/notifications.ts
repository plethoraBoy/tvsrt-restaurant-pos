import { Platform } from "react-native";
import * as Notifications from "expo-notifications";

let configured = false;

export function configureNotificationHandler(): void {
  if (configured) return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

export async function registerForPushNotifications(): Promise<string | null> {
  configureNotificationHandler();
  if (Platform.OS === "web") return null;
  try {
    const current = await Notifications.getPermissionsAsync();
    const granted =
      current.status === "granted" ? current : await Notifications.requestPermissionsAsync();
    if (granted.status !== "granted") return null;
    const token = await Notifications.getExpoPushTokenAsync();
    return token.data;
  } catch {
    return null;
  }
}

export async function showLocalNotification(title: string, body: string): Promise<void> {
  configureNotificationHandler();
  if (Platform.OS === "web") return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title, body },
      trigger: null,
    });
  } catch {
    // Notifications are best-effort and must never block POS flows.
  }
}
