import { describe, expect, it } from "vitest";
import { buildLoginRequest, readLoginSession } from "@/lib/auth/loginRequest";

describe("web login request", () => {
  it("sends the identifier field accepted by the production login DTO", () => {
    expect(buildLoginRequest({ identifier: "admin@pos.com", password: "password123" })).toEqual({
      identifier: "admin@pos.com",
      password: "password123",
    });
  });

  it("keeps the email-only form field compatible", () => {
    expect(buildLoginRequest({ email: "admin@pos.com", password: "password123" })).toEqual({
      identifier: "admin@pos.com",
      password: "password123",
    });
  });
});

describe("web login response", () => {
  const user = { id: "u1", email: "admin@pos.com", name: "Admin", roleId: "r1" };

  it("reads the backend access_token response", () => {
    expect(readLoginSession({ access_token: "jwt", user })).toEqual({ token: "jwt", user });
  });

  it("accepts the legacy accessToken field", () => {
    expect(readLoginSession({ accessToken: "jwt", user })).toEqual({ token: "jwt", user });
  });

  it("rejects a response without a token or user", () => {
    expect(readLoginSession({ user })).toBeNull();
    expect(readLoginSession({ access_token: "jwt" })).toBeNull();
  });
});
