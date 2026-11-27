import { describe, expect, it } from "vitest";
import { presentQueueStatus } from "@/features/offline/conflictPresentation";

describe("offline sync presentation", () => {
  it("distinguishes pending, syncing and synced sales", () => {
    expect(presentQueueStatus("PENDING").label).toBe("Pending");
    expect(presentQueueStatus("SYNCING").canRetry).toBe(false);
    expect(presentQueueStatus("SYNCED").tone).toBe("success");
  });

  it("offers a retry that preserves idempotency for failed sales", () => {
    const failed = presentQueueStatus("FAILED", 3);
    expect(failed.canRetry).toBe(true);
    expect(failed.description).toContain("idempotency key is kept");
  });

  it("requires review for terminal conflicts without discarding the sale", () => {
    const conflict = presentQueueStatus("CONFLICT");
    expect(conflict.label).toBe("Review conflict");
    expect(conflict.tone).toBe("danger");
    expect(conflict.description).toContain("Review the sale");
  });
});
