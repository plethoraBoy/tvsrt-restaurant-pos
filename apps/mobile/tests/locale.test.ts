import { DEFAULT_LOCALE } from "@restaurant-pos/configuration";
import { LOCALE_STORAGE_KEY, STORAGE_KEYS, localeDisplayName } from "@restaurant-pos/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { translate } from "@/lib/i18n";
import { readText, removeKey, writeJson } from "@/lib/storage";
import { usePreferencesStore } from "@/stores/preferences";

describe("mobile locale selection", () => {
  beforeEach(() => {
    usePreferencesStore.setState({ locale: DEFAULT_LOCALE, hydrated: false });
  });

  it("selects English and Tamil with translated UI labels", () => {
    expect(translate("en", "nav.orders")).toBe("Orders");
    expect(translate("ta", "nav.orders")).toBe("ஆர்டர்கள்");
    expect(localeDisplayName("en")).toBe("English");
    expect(localeDisplayName("ta")).toBe("தமிழ்");
  });

  it("switches immediately in both directions", () => {
    void usePreferencesStore.getState().setLocale("ta");
    expect(usePreferencesStore.getState().locale).toBe("ta");
    expect(translate(usePreferencesStore.getState().locale, "nav.pos")).toBe("POS முனையம்");

    void usePreferencesStore.getState().setLocale("en");
    expect(usePreferencesStore.getState().locale).toBe("en");
    expect(translate(usePreferencesStore.getState().locale, "nav.pos")).toBe("POS Terminal");
  });

  it("persists the selection and restores it on reopen", async () => {
    await usePreferencesStore.getState().setLocale("ta");

    expect(await readText(LOCALE_STORAGE_KEY)).toBe("ta");

    // Simulate a fresh process: reset in-memory state, then hydrate from storage.
    usePreferencesStore.setState({ locale: "en", hydrated: false });
    await usePreferencesStore.getState().hydrate();

    expect(usePreferencesStore.getState().hydrated).toBe(true);
    expect(usePreferencesStore.getState().locale).toBe("ta");
  });

  it("migrates a legacy locale stored inside the preferences blob", async () => {
    await removeKey(LOCALE_STORAGE_KEY);
    await writeJson(STORAGE_KEYS.preferences, { appearance: "system", locale: "ta" });
    usePreferencesStore.setState({ locale: "en", hydrated: false });

    await usePreferencesStore.getState().hydrate();

    expect(usePreferencesStore.getState().locale).toBe("ta");
    expect(await readText(LOCALE_STORAGE_KEY)).toBe("ta");
  });
});
