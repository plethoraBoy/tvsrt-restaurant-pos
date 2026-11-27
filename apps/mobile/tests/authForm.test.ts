import { describe, expect, it } from "vitest";
import {
  AUTH_ERROR_MESSAGE_KEYS,
  authErrorKind,
  validateCredentials,
} from "@/lib/authForm";

describe("login form guards", () => {
  it("flags empty identifiers and passwords", () => {
    expect(validateCredentials({ identifier: "   ", password: "" })).toEqual({
      identifier: "required",
      password: "required",
    });
    expect(validateCredentials({ identifier: "cashier", password: "secret" })).toEqual({});
  });

  it("maps transport and credential failures to distinct states", () => {
    expect(authErrorKind({ status: 401 })).toBe("invalid");
    expect(authErrorKind({ status: 0, code: "NETWORK_ERROR" })).toBe("network");
    expect(authErrorKind({ code: "TIMEOUT" })).toBe("timeout");
    expect(authErrorKind({ message: "auth.storageUnavailable" })).toBe("storage");
    expect(authErrorKind({ status: 500 })).toBe("server");
  });

  it("uses stable translation keys for every error state", () => {
    expect(AUTH_ERROR_MESSAGE_KEYS.invalid).toBe("auth.invalid");
    expect(AUTH_ERROR_MESSAGE_KEYS.network).toBe("auth.backendUnreachable");
    expect(AUTH_ERROR_MESSAGE_KEYS.storage).toBe("auth.storageUnavailable");
    expect(AUTH_ERROR_MESSAGE_KEYS.server).toBe("auth.serverError");
  });
});
