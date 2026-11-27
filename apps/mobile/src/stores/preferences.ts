import {
  DEFAULT_APPEARANCE,
  DEFAULT_LOCALE,
  type AppearanceMode,
  type Locale,
} from "@restaurant-pos/configuration";
import { LOCALE_STORAGE_KEY, STORAGE_KEYS, resolveLocale } from "@restaurant-pos/shared";
import { create } from "zustand";
import { readJson, readText, writeJson, writeText } from "@/lib/storage";

interface PersistedPreferences {
  appearance: AppearanceMode;
  locale: Locale;
  branchId?: string;
}

interface PreferencesState extends PersistedPreferences {
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setAppearance: (appearance: AppearanceMode) => Promise<void>;
  setLocale: (locale: Locale) => Promise<void>;
  setBranchId: (branchId?: string) => Promise<void>;
}

const defaults: PersistedPreferences = {
  appearance: DEFAULT_APPEARANCE,
  locale: DEFAULT_LOCALE,
};

export const usePreferencesStore = create<PreferencesState>((set, get) => {
  const persist = () => {
    const { appearance, locale, branchId } = get();
    // Locale has one canonical home; the older preferences copy is only read for migration.
    void writeText(LOCALE_STORAGE_KEY, locale);
    void writeJson<Omit<PersistedPreferences, "locale">>(STORAGE_KEYS.preferences, {
      appearance,
      branchId,
    });
  };

  return {
    ...defaults,
    hydrated: false,
    hydrate: async () => {
      const [saved, storedLocale] = await Promise.all([
        readJson<PersistedPreferences>(STORAGE_KEYS.preferences, defaults),
        readText(LOCALE_STORAGE_KEY),
      ]);
      const locale = resolveLocale(storedLocale ?? saved.locale, DEFAULT_LOCALE);
      if (!storedLocale) void writeText(LOCALE_STORAGE_KEY, locale);
      set({ appearance: saved.appearance ?? defaults.appearance, locale, branchId: saved.branchId, hydrated: true });
    },
    setAppearance: async (appearance) => {
      set({ appearance });
      persist();
    },
    setLocale: async (locale) => {
      set({ locale });
      persist();
    },
    setBranchId: async (branchId) => {
      set({ branchId });
      persist();
    },
  };
});
