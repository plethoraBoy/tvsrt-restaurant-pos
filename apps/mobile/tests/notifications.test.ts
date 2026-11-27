import { describe, expect, it } from "vitest";
import {
  resolveNotificationBody,
  resolveNotificationTitle,
} from "@/lib/notificationText";
import type { AppNotification } from "@/stores/notifications";

const persisted = {
  id: "notification-1",
  kind: "order" as const,
  createdAt: "2026-01-02T10:30:00.000Z",
  read: false,
  titleKey: "notifications.orderCreated",
  titleParams: { number: "A100" },
  bodySegments: [
    { key: "common.labels.table" },
    { text: "T-4" },
    { key: "common.states.offline" },
  ],
} satisfies AppNotification;

describe("persisted notification text", () => {
  it("resolves keys at render time in both locales", () => {
    expect(resolveNotificationTitle(persisted, "en")).toBe("New order A100");
    expect(resolveNotificationTitle(persisted, "ta")).toBe("புதிய ஆர்டர் A100");

    expect(resolveNotificationBody(persisted, "en")).toBe("Table · T-4 · Offline");
    expect(resolveNotificationBody(persisted, "ta")).toBe("மேசை · T-4 · இணையமற்றது");
  });

  it("keeps business data unchanged when the locale switches", () => {
    const en = resolveNotificationBody(persisted, "en");
    const ta = resolveNotificationBody(persisted, "ta");

    expect(en).toContain("T-4");
    expect(ta).toContain("T-4");
    expect(en).not.toBe(ta);
  });

  it("still renders legacy persisted snapshots", () => {
    const legacy = {
      id: "legacy-1",
      kind: "info" as const,
      createdAt: "2026-01-02T10:30:00.000Z",
      read: true,
      title: "Old title",
      body: "Old body",
    } satisfies AppNotification;

    expect(resolveNotificationTitle(legacy, "ta")).toBe("Old title");
    expect(resolveNotificationBody(legacy, "ta")).toBe("Old body");
  });

  it("resolves nested key params for kitchen status changes", () => {
    const kitchenNotice = {
      ...persisted,
      titleKey: "kitchen.announcements.statusChanged",
      titleParams: {
        order: "A100",
        status: { key: "kitchen.status.ready" },
      },
      bodySegments: undefined,
    } satisfies AppNotification;

    expect(resolveNotificationTitle(kitchenNotice, "ta")).toBe(
      "ஆர்டர் A100 இப்போது தயார்",
    );
  });
});
