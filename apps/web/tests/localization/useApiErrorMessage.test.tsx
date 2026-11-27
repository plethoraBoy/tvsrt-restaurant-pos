import type { ReactNode } from "react";
import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { MESSAGES, POS_TIME_ZONE, type Locale } from "@restaurant-pos/shared";
import { describe, expect, it } from "vitest";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";

const backendError = {
  response: {
    data: {
      statusCode: 409,
      code: "conflict",
      message: "Backend rejected the charge in English",
    },
  },
};

function wrapperFor(locale: Locale) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]} timeZone={POS_TIME_ZONE}>
        {children}
      </NextIntlClientProvider>
    );
  };
}

describe("useApiErrorMessage", () => {
  it("uses the stable English API message in the English locale", () => {
    const { result } = renderHook(() => useApiErrorMessage(), { wrapper: wrapperFor("en") });
    const message = result.current(backendError);
    expect(message).toBe(MESSAGES.en.api.errors.conflict);
    expect(message).not.toContain("Backend rejected the charge in English");
  });

  it("uses the stable Tamil API message in the Tamil locale", () => {
    const { result } = renderHook(() => useApiErrorMessage(), { wrapper: wrapperFor("ta") });
    const message = result.current(backendError);
    expect(message).toBe(MESSAGES.ta.api.errors.conflict);
    expect(message).not.toContain("Backend rejected the charge in English");
  });
});
