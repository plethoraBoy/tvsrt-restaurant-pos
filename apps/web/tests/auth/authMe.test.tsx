import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import api from "@/lib/api";
import { createQueryClient } from "@/lib/query/client";
import { useAuthMe } from "@/hooks/useAuthMe";
import { useAuthStore } from "@/store/authStore";

function wrapperFor(client: ReturnType<typeof createQueryClient>) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

const signedInUser = {
  id: "u1",
  name: "Cashier",
  email: "cashier@pos.test",
  role: "Cashier",
  permissions: ["orders.view"],
};

describe("useAuthMe", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().logout();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    useAuthStore.getState().logout();
  });

  it("does not fetch when there is no signed-in user", () => {
    const get = vi.spyOn(api, "get").mockResolvedValue({ data: { user: signedInUser } } as never);
    renderHook(() => useAuthMe(), { wrapper: wrapperFor(createQueryClient()) });
    expect(get).not.toHaveBeenCalled();
  });

  it("fetches /auth/me once and normalizes branch fields into the store", async () => {
    useAuthStore.getState().setAuth(signedInUser, "access", "refresh");
    const get = vi.spyOn(api, "get").mockResolvedValue({
      data: { user: { ...signedInUser, branchId: null, branchName: null } },
    } as never);

    const { result } = renderHook(() => useAuthMe(), { wrapper: wrapperFor(createQueryClient()) });

    await waitFor(() => expect(result.current.data).toBeTruthy());
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith("/auth/me");
    await waitFor(() => expect(useAuthStore.getState().user?.role).toBe("Cashier"));
    expect(useAuthStore.getState().user?.branchId).toBeUndefined();
    expect(useAuthStore.getState().user?.branchName).toBeUndefined();
  });
});
