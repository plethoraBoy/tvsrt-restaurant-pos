import { describe, expect, it, vi } from "vitest";
import {
  backendMessage,
  serverResultMessage,
} from "@/app/[locale]/(app)/admin/backend/messages";

describe("admin backend local messages", () => {
  it("uses English text in the English locale", () => {
    expect(backendMessage("en", "devControl.token")).toBe("Dev control token");
    expect(backendMessage("en", "apis.confirmAndRun")).toBe("Confirm and run");
  });

  it("uses Tamil text in the Tamil locale without English leakage", () => {
    const token = backendMessage("ta", "devControl.token");
    expect(token).toContain("டோக்கன்");
    expect(token).not.toContain("Dev control token");
    expect(backendMessage("ta", "apis.confirmAndRun")).not.toContain("Confirm and run");
  });

  it("interpolates endpoint details into the confirmation message", () => {
    const message = backendMessage("en", "apis.confirmSingleWrite", {
      method: "POST",
      path: "/orders",
    });
    expect(message).toContain("POST /orders");
    expect(message).not.toContain("{method}");
  });

  it("maps known development route text through shared or localized messages", () => {
    const translateKey = vi.fn((key: string) => `translated:${key}`);
    expect(
      serverResultMessage("ta", "Backend is already running.", translateKey),
    ).toContain("இயங்குகிறது");
    expect(
      serverResultMessage("ta", "Server control is disabled in production.", translateKey),
    ).toBe("translated:adminBackend.server.disabled");
  });

  it("uses a localized action error for unknown backend text", () => {
    const translateKey = vi.fn((key: string) => `translated:${key}`);
    expect(serverResultMessage("ta", "Unexpected SQLSTATE 23505", translateKey)).toBe(
      "translated:server.actionError",
    );
  });
});
