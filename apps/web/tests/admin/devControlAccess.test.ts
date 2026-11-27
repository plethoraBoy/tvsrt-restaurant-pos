import { describe, expect, it } from "vitest";
import {
  apiTesterWritesEnabled,
  checkDevControlAccess,
  DEV_CONTROL_TOKEN_HEADER,
} from "@/app/api/dev/backend/_lib/dev-control-access";

const developmentEnv = { NODE_ENV: "development" } as NodeJS.ProcessEnv;

describe("checkDevControlAccess", () => {
  it("denies production even when the correct token is supplied", () => {
    const headers = new Headers({ [DEV_CONTROL_TOKEN_HEADER]: "secret" });
    const result = checkDevControlAccess(headers, {
      NODE_ENV: "production",
      DEV_CONTROL_TOKEN: "secret",
    });

    expect(result).toEqual({
      allowed: false,
      status: 403,
      error: "Dev backend controls are disabled outside development.",
    });
  });

  it("denies non-development environments by default", () => {
    const result = checkDevControlAccess(new Headers(), { NODE_ENV: "test" });
    expect(result.allowed).toBe(false);
    if (!result.allowed) expect(result.status).toBe(403);
  });

  it("allows development when no token is configured", () => {
    expect(checkDevControlAccess(new Headers(), developmentEnv)).toEqual({ allowed: true });
  });

  it("returns 401 when a configured token is missing", () => {
    const result = checkDevControlAccess(new Headers(), {
      ...developmentEnv,
      DEV_CONTROL_TOKEN: "secret",
    });

    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.status).toBe(401);
      expect(result.error).toContain(DEV_CONTROL_TOKEN_HEADER);
    }
  });

  it("returns 403 when the configured token does not match", () => {
    const result = checkDevControlAccess(
      new Headers({ [DEV_CONTROL_TOKEN_HEADER]: "wrong" }),
      { ...developmentEnv, DEV_CONTROL_TOKEN: "secret" },
    );

    expect(result).toEqual({ allowed: false, status: 403, error: "Invalid dev control token." });
  });

  it("allows a matching token", () => {
    const result = checkDevControlAccess(
      new Headers({ [DEV_CONTROL_TOKEN_HEADER]: "secret" }),
      { ...developmentEnv, DEV_CONTROL_TOKEN: "secret" },
    );
    expect(result).toEqual({ allowed: true });
  });
});

describe("apiTesterWritesEnabled", () => {
  it("is opt-in and case sensitive", () => {
    expect(apiTesterWritesEnabled(developmentEnv)).toBe(false);
    expect(apiTesterWritesEnabled({ ...developmentEnv, NEXT_PUBLIC_ENABLE_API_TESTER_WRITES: "1" })).toBe(false);
    expect(apiTesterWritesEnabled({ ...developmentEnv, NEXT_PUBLIC_ENABLE_API_TESTER_WRITES: "TRUE" })).toBe(false);
    expect(apiTesterWritesEnabled({ ...developmentEnv, NEXT_PUBLIC_ENABLE_API_TESTER_WRITES: "true" })).toBe(true);
  });
});
