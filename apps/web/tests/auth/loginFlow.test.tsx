import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LoginPage from "@/app/[locale]/login/page";
import { useAuthStore } from "@/store/authStore";

const { post, replace, requestAuthMe, refreshSocketAuth } = vi.hoisted(() => ({
  post: vi.fn(),
  replace: vi.fn(),
  requestAuthMe: vi.fn(),
  refreshSocketAuth: vi.fn(),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "en",
}));

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/lib/api", () => ({ default: { post, get: vi.fn() } }));
vi.mock("@/hooks/useAuthMe", () => ({ requestAuthMe }));
vi.mock("@/lib/socket", () => ({
  refreshSocketAuth,
  socket: { disconnect: vi.fn(), connect: vi.fn() },
}));
vi.mock("@/components/layout/ThemeToggle", () => ({ default: () => null }));
vi.mock("@/components/shared/BrandLogo", () => ({ default: () => null }));
vi.mock("@/components/shared/BrandMark", () => ({ default: () => null }));

describe("web login flow", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().logout();
    vi.clearAllMocks();
    post.mockResolvedValue({
      data: {
        access_token: "jwt",
        user: { id: "u1", email: "admin@pos.com", name: "Admin", roleId: "r1" },
      },
    });
    requestAuthMe.mockResolvedValue({
      id: "u1",
      email: "admin@pos.com",
      name: "Admin",
      role: "Super Admin",
      permissions: ["dashboard.view", "orders.view"],
    });
  });

  afterEach(() => {
    cleanup();
    Reflect.deleteProperty(window, "posDesktop");
    window.history.replaceState({}, "", "/en/login");
  });

  it("uses the single bearer token and resolves permissions from /auth/me", async () => {
    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText(/auth\.identifier/), {
      target: { value: "admin@pos.com" },
    });
    fireEvent.change(screen.getByLabelText(/auth\.password/), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "auth.signIn" }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    expect(post).toHaveBeenCalledWith("/auth/login", {
      identifier: "admin@pos.com",
      password: "password123",
    });
    expect(requestAuthMe).toHaveBeenCalledOnce();
    expect(refreshSocketAuth).toHaveBeenCalledOnce();
    expect(useAuthStore.getState().accessToken).toBe("jwt");
    expect(useAuthStore.getState().refreshToken).toBe("");
  });

  it("returns a validated terminal login to the POS route", async () => {
    Object.defineProperty(window, "posDesktop", { value: {}, configurable: true });
    window.history.replaceState({}, "", "/en/login?terminal=1");
    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText(/auth\.identifier/), {
      target: { value: "admin@pos.com" },
    });
    fireEvent.change(screen.getByLabelText(/auth\.password/), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "auth.signIn" }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/pos?terminal=1"));
  });
});
