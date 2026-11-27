import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import LocaleSwitcher from "@/components/layout/LocaleSwitcher";

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  push: vi.fn(),
  applyWebLocale: vi.fn(),
  pathname: "/orders",
}));

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => mocks.pathname,
  useRouter: () => ({ replace: mocks.replace, push: mocks.push }),
}));

vi.mock("@/i18n/routing", () => ({ routing: { locales: ["en", "ta"] } }));

vi.mock("@/lib/locale", () => ({ applyWebLocale: mocks.applyWebLocale }));

vi.mock("@restaurant-pos/ui", () => ({
  Dropdown: ({
    children,
    onSelectionChange,
  }: {
    children?: ReactNode;
    onSelectionChange?: (keys: Set<string>) => void;
  }) => (
    <div>
      <button type="button" onClick={() => onSelectionChange?.(new Set(["ta"]))}>
        switch-ta
      </button>
      {children}
    </div>
  ),
  DropdownTrigger: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  DropdownContent: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  DropdownItem: ({ children, id }: { children?: ReactNode; id?: string }) => (
    <span data-testid={`locale-option-${id}`}>{children}</span>
  ),
}));

describe("LocaleSwitcher", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("uses the locale-aware router so history remains back/forward safe", () => {
    const historySpy = vi.spyOn(window.history, "replaceState").mockImplementation(() => {});

    render(<LocaleSwitcher />);
    fireEvent.click(screen.getByRole("button", { name: "switch-ta" }));

    expect(mocks.applyWebLocale).toHaveBeenCalledWith("ta", { updateUrl: false });
    expect(mocks.replace).toHaveBeenCalledWith("/orders", { locale: "ta" });
    expect(mocks.push).not.toHaveBeenCalled();
    expect(historySpy).not.toHaveBeenCalled();

    historySpy.mockRestore();
  });

  it("renders every configured locale option", () => {
    render(<LocaleSwitcher />);
    expect(screen.getByTestId("locale-option-en")).toBeTruthy();
    expect(screen.getByTestId("locale-option-ta")).toBeTruthy();
  });
});
